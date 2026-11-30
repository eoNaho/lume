import type { BookFormat } from '../library/format.js';
import { NetError, fetchJson, type NetDeps } from './net.js';
import type { Provider, ProviderBook, ProviderFile } from './types.js';

/**
 * Open Library + Internet Archive: só livros de ACESSO PÚBLICO (domínio público ou licença aberta). Os emprestáveis
 * (que exigem conta e DRM) ficam de fora porque a busca filtra por `ebook_access:public`.
 */

const SEARCH = 'https://openlibrary.org/search.json';
const HOSTS = ['openlibrary.org', 'archive.org'];
const IA_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{2,99}$/;

interface OlDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  ia?: string[];
  language?: string[];
  subject?: string[];
}

interface IaMetadata {
  metadata?: { title?: string | string[]; creator?: string | string[]; language?: string | string[]; date?: string; subject?: string | string[]; description?: string | string[] };
  files?: { name: string; format?: string; size?: string; private?: string }[];
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export function mapOpenLibraryDoc(d: OlDoc): ProviderBook | null {
  const ia = d.ia?.find((x) => IA_ID.test(x));
  if (!ia || !d.title) return null;
  return {
    ref: ia,
    title: d.title.trim(),
    author: (d.author_name ?? []).join('; '),
    language: d.language?.[0] ?? '',
    year: d.first_publish_year,
    genre: d.subject?.find((s) => s.length <= 30),
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
    files: [], // os arquivos só aparecem ao abrir o item no Internet Archive (resolve)
  };
}

/** Escolhe os arquivos baixáveis de um item do Internet Archive: EPUB primeiro, depois PDF. Ignora privados e protegidos. */
export function pickArchiveFiles(ia: string, files: NonNullable<IaMetadata['files']>): ProviderFile[] {
  const out: ProviderFile[] = [];
  const add = (format: BookFormat, f: { name: string; size?: string }) =>
    out.push({ format, url: `https://archive.org/download/${ia}/${f.name.split('/').map(encodeURIComponent).join('/')}`, size: f.size ? Number(f.size) : undefined });
  const ok = files.filter((f) => !f.private && !/encrypted|acsm|lcp/i.test(f.format ?? ''));
  const epub = ok.find((f) => /\.epub$/i.test(f.name));
  if (epub) add('epub', epub);
  const pdf = ok.find((f) => /\.pdf$/i.test(f.name) && !/_bw\.pdf$|_text\.pdf$/i.test(f.name)) ?? ok.find((f) => /\.pdf$/i.test(f.name));
  if (pdf) add('pdf', pdf);
  return out;
}

export function openLibrary(deps: NetDeps): Provider {
  const net = { hosts: HOSTS, allowPrivate: false };
  return {
    id: 'openlibrary',
    name: 'Open Library / Internet Archive',
    description: 'Livros de acesso público (domínio público e licenças abertas).',
    kind: 'builtin',
    hosts: HOSTS,
    allowPrivate: false,

    async search(query, page) {
      const q = new URLSearchParams({
        q: `${query.trim() || 'subject:fiction'} ebook_access:public`,
        fields: 'key,title,author_name,cover_i,first_publish_year,ia,language,subject',
        limit: '20',
        page: String(Math.max(1, page)),
      });
      const data = await fetchJson<{ docs?: OlDoc[]; numFound?: number; start?: number }>(`${SEARCH}?${q}`, net, deps);
      const docs = data.docs ?? [];
      const items = docs.map(mapOpenLibraryDoc).filter((x): x is ProviderBook => !!x);
      return { items, hasMore: (data.start ?? 0) + docs.length < (data.numFound ?? 0) };
    },

    async resolve(ref) {
      if (!IA_ID.test(ref)) throw new NetError('type', 'Identificador inválido.');
      const meta = await fetchJson<IaMetadata>(`https://archive.org/metadata/${ref}`, net, deps, 8 * 1024 * 1024);
      const files = pickArchiveFiles(ref, meta.files ?? []);
      if (files.length === 0) throw new NetError('type', 'Este item não tem EPUB nem PDF livre para baixar.');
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
