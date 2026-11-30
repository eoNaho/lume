import { setTimeout as wait } from 'node:timers/promises';
import type { BookFormat } from '../library/format.js';
import { NetError, fetchJson, type NetDeps } from './net.js';
import { filterSearchItems, openLibraryLanguage } from './filters.js';
import type { Provider, ProviderBook, ProviderFile, SearchFilters } from './types.js';

/**
 * A busca da Open Library agrupa edições por obra. Use o item do Internet Archive da edição pública selecionada,
 * pois os identificadores agregados da obra podem pertencer a edições de empréstimo.
 */

const SEARCH = 'https://openlibrary.org/search.json';
const HOSTS = ['openlibrary.org', 'archive.org'];
const IA_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{2,99}$/;
const PAGE_SIZE = 20;
const SEARCH_TTL = 10 * 60_000;
const SEARCH_INTERVAL = 1100;
const MAX_SEARCH_WAIT = 12_000;
const FIELDS = [
  'key', 'title', 'author_name', 'subject', 'first_publish_year', 'cover_i', 'editions',
  'editions.title', 'editions.ia', 'editions.ebook_access', 'editions.language', 'editions.cover_i',
].join(',');

interface OlEdition {
  title?: string;
  ia?: string[];
  ebook_access?: string;
  cover_i?: number;
  language?: string[];
}

interface OlDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  subject?: string[];
  editions?: { docs?: OlEdition[] };
}

interface IaMetadata {
  is_dark?: boolean | string;
  metadata?: {
    'access-restricted-item'?: boolean | string;
    title?: string | string[];
    creator?: string | string[];
    language?: string | string[];
    date?: string;
    subject?: string | string[];
    description?: string | string[];
    mediatype?: string;
  };
  files?: { name: string; format?: string; size?: string | number; private?: string | boolean }[];
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const restricted = (flag: boolean | string | undefined) => !!flag && flag !== 'false' && flag !== '0';

export function openLibrarySearchQuery(query: string, filters: SearchFilters = {}) {
  const value = query.trim();
  const isbn = value.replace(/[\s-]/g, '').toUpperCase();
  const isIsbn = /^(?:\d{9}[\dX]|97[89]\d{10})$/.test(isbn);
  const term = value.replace(/[+!(){}\[\]^"~*?:\\/&|-]/g, '\\$&').replace(/\b(?:AND|OR|NOT)\b/g, (word) => word.toLowerCase());
  const match = isIsbn ? `isbn:${isbn}` : `(title:(${term}) OR author:(${term}))`;
  const language = openLibraryLanguage(filters.language);
  return language ? `${match} AND language:${language}` : match;
}

function normalizeSearchText(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function matchesOpenLibrarySearch(doc: OlDoc, query: string): boolean {
  const compact = query.replace(/[\s-]/g, '').toUpperCase();
  if (/^(?:\d{9}[\dX]|97[89]\d{10})$/.test(compact)) return true;
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return false;
  const fields = [doc.title ?? '', ...(doc.author_name ?? []), ...(doc.editions?.docs ?? []).map((e) => e.title ?? '')]
    .map(normalizeSearchText);
  return terms.every((term) => fields.some((field) => field.includes(term)));
}

export function mapOpenLibraryDoc(d: OlDoc): ProviderBook | null {
  const edition = d.editions?.docs?.find((e) => e.ebook_access === 'public' && e.ia?.some((id) => IA_ID.test(id)));
  const ia = edition?.ia?.find((id) => IA_ID.test(id));
  const title = edition?.title?.trim() || d.title?.trim();
  if (!title) return null;
  if (!edition || !ia) {
    const workId = /^\/works\/(OL\d+W)$/.exec(d.key ?? '')?.[1];
    if (!workId) return null;
    const coverId = edition?.cover_i ?? d.cover_i;
    return {
      ref: `olwork:${workId}`,
      title,
      author: (d.author_name ?? []).join('; '),
      language: edition?.language?.[0] ?? '',
      year: d.first_publish_year,
      genre: d.subject?.find((s) => s.length <= 30),
      cover: coverId && Number.isInteger(coverId) && coverId > 0
        ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg?default=false` : undefined,
      files: [],
      canDownload: false,
    };
  }
  const coverId = edition.cover_i ?? d.cover_i;
  return {
    ref: ia,
    title,
    author: (d.author_name ?? []).join('; '),
    language: edition.language?.[0] ?? '',
    year: d.first_publish_year,
    genre: d.subject?.find((s) => s.length <= 30),
    cover: coverId && Number.isInteger(coverId) && coverId > 0
      ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg?default=false` : undefined,
    files: [], // os arquivos só aparecem ao abrir o item no Internet Archive (resolve)
  };
}

/** Escolhe os arquivos baixáveis de um item do Internet Archive: EPUB primeiro, depois PDF. Ignora privados e protegidos. */
export function pickArchiveFiles(ia: string, files: NonNullable<IaMetadata['files']>): ProviderFile[] {
  const out: ProviderFile[] = [];
  const add = (format: BookFormat, f: NonNullable<IaMetadata['files']>[number]) => {
    const size = Number(f.size);
    out.push({
      format,
      url: `https://archive.org/download/${ia}/${f.name.split('/').map(encodeURIComponent).join('/')}`,
      size: Number.isFinite(size) && size > 0 ? size : undefined,
    });
  };
  const ok = files.filter((f) => typeof f.name === 'string'
    && f.name.split('/').every((part) => part && part !== '.' && part !== '..')
    && !restricted(f.private) && !/encrypted|acsm|lcp|drm/i.test(f.format ?? ''));
  const epub = ok.find((f) => /\.epub$/i.test(f.name));
  if (epub) add('epub', epub);
  const pdf = ok.find((f) => /\.pdf$/i.test(f.name) && !/_bw\.pdf$|_text\.pdf$/i.test(f.name)) ?? ok.find((f) => /\.pdf$/i.test(f.name));
  if (pdf) add('pdf', pdf);
  return out;
}

export function openLibrary(deps: NetDeps, contact?: string): Provider {
  const net = { hosts: HOSTS, allowPrivate: false };
  const searchNet = {
    ...net, headers: { 'user-agent': contact ? `Lume (+https://github.com/eoNaho/lume; ${contact})` : 'Lume (+https://github.com/eoNaho/lume)' },
  };
  const cache = new Map<string, { expiresAt: number; result: ReturnType<Provider['search']> }>();
  let nextSearch = 0;
  return {
    id: 'openlibrary',
    name: 'Open Library / Internet Archive',
    description: 'Busque por título, autor ou ISBN. O servidor importa edições de acesso público do Internet Archive.',
    kind: 'builtin',
    hosts: HOSTS,
    allowPrivate: false,
    fallbackFormats: true,

    search(query, page, filters: SearchFilters = {}) {
      const q = new URLSearchParams({
        q: openLibrarySearchQuery(query, filters),
        fields: FIELDS,
        lang: 'pt',
        limit: String(PAGE_SIZE),
        page: String(Math.max(1, page)),
      });
      const url = `${SEARCH}?${q}`;
      const now = Date.now();
      const saved = cache.get(url);
      if (saved && saved.expiresAt > now) return saved.result;
      const delay = Math.max(0, nextSearch - now);
      if (delay > MAX_SEARCH_WAIT) return Promise.reject(new NetError('rate', 'Há muitas buscas na Open Library. Tente novamente em instantes.'));
      nextSearch = now + delay + SEARCH_INTERVAL;
      cache.delete(url);
      if (cache.size >= 128) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      const result = wait(delay)
        .then(() => fetchJson<{ docs?: OlDoc[]; numFound?: number; num_found?: number; start?: number }>(url, searchNet, deps))
        .then((data) => {
          if (!Array.isArray(data?.docs)) throw new NetError('type', 'A Open Library enviou uma busca incompleta.');
          const items = new Map<string, ProviderBook>();
          for (const doc of data.docs) {
            if (!matchesOpenLibrarySearch(doc, query)) continue;
            const item = mapOpenLibraryDoc(doc);
            if (item && !items.has(item.ref)) items.set(item.ref, item);
          }
          const start = data.start ?? (Math.max(1, page) - 1) * PAGE_SIZE;
          return { items: filterSearchItems([...items.values()], filters), hasMore: start + data.docs.length < (data.numFound ?? data.num_found ?? 0) };
        }).catch((e) => {
          if (cache.get(url)?.result === result) cache.delete(url);
          throw e;
        });
      cache.set(url, { expiresAt: now + SEARCH_TTL, result });
      return result;
    },

    async resolve(ref) {
      if (/^olwork:OL\d+W$/.test(ref)) {
        throw new NetError('no_file', 'A obra foi encontrada, mas não há edição disponível para download público direto.');
      }
      if (!IA_ID.test(ref)) throw new NetError('type', 'Identificador inválido.');
      const meta = await fetchJson<IaMetadata>(`https://archive.org/metadata/${ref}`, net, deps, 8 * 1024 * 1024);
      if (!meta?.metadata || restricted(meta.is_dark) || restricted(meta.metadata['access-restricted-item'])) {
        throw new NetError('no_file', 'Esta edição não está disponível para download público.');
      }
      if (meta.metadata.mediatype && meta.metadata.mediatype !== 'texts') {
        throw new NetError('no_file', 'O item do Internet Archive não é um livro.');
      }
      const files = pickArchiveFiles(ref, meta.files ?? []);
      if (files.length === 0) throw new NetError('no_file', 'Esta edição não tem EPUB nem PDF para download público.');
      const m = meta.metadata ?? {};
      const year = Number(/^\d{4}/.exec(m.date ?? '')?.[0]);
      return {
        ref,
        title: first(m.title).trim() || ref,
        author: first(m.creator).trim(),
        language: first(m.language).trim(),
        year: Number.isFinite(year) ? year : undefined,
        genre: first(m.subject).split(/[;,]/)[0]?.trim() || undefined,
        description: first(m.description).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000) || undefined,
        cover: `https://archive.org/services/img/${ref}`,
        files,
      };
    },
  };
}
