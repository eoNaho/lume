import type { BookFormat } from '../library/format.js';
import { NetError, fetchText, type NetDeps } from './net.js';
import { filterSearchItems } from './filters.js';
import type { Provider, ProviderBook, ProviderFile, SearchFilters } from './types.js';

/**
 * Catálogo OPDS (o padrão aberto de catálogos de e-books: Standard Ebooks, Calibre, Calibre-Web, Kavita...).
 * É o admin quem cadastra o endereço; o servidor acessa só aquele host. Lê o feed Atom com um extrator leve,
 * sem biblioteca de XML.
 */

const ACQ = 'http://opds-spec.org/acquisition';
const TYPE: Record<string, BookFormat> = {
  'application/epub+zip': 'epub',
  'application/pdf': 'pdf',
  'application/x-cbz': 'cbz',
  'application/vnd.comicbook+zip': 'cbz',
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
// decodifica ANTES de tirar as tags: descrições em HTML vêm escapadas (&lt;p&gt;...) e só depois viram tags de verdade
const text = (s: string) => decode(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? '');
  return out;
}
const linksOf = (xml: string) => [...xml.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => attrs(m[1]));
const tagText = (xml: string, name: string) => {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  return m ? text(m[1]) : '';
};
const abs = (href: string, base: string) => {
  try {
    return new URL(href, base).toString();
  } catch {
    return '';
  }
};

/** Os livros de um feed. Entradas sem arquivo (subseções de navegação) ficam de fora. */
export function parseOpdsEntries(xml: string, base: string): ProviderBook[] {
  const out: ProviderBook[] = [];
  for (const m of xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)) {
    const e = m[0];
    const files: ProviderFile[] = [];
    let cover: string | undefined;
    for (const l of linksOf(e)) {
      const rel = l.rel ?? '';
      const href = l.href ? abs(l.href, base) : '';
      if (!href) continue;
      if (rel.startsWith(ACQ)) {
        const format = TYPE[(l.type ?? '').split(';')[0].trim().toLowerCase()];
        if (format && !files.some((f) => f.format === format)) files.push({ format, url: href, size: Number(l.length) || undefined });
      } else if (rel === 'http://opds-spec.org/image' || (rel === 'http://opds-spec.org/image/thumbnail' && !cover)) {
        cover = href;
      }
    }
    if (files.length === 0) continue;
    const author = [...e.matchAll(/<author\b[\s\S]*?<name\b[^>]*>([\s\S]*?)<\/name>/gi)].map((a) => text(a[1])).filter(Boolean).join('; ');
    const year = Number(/(\d{4})/.exec(tagText(e, 'dc:issued') || tagText(e, 'published'))?.[1]);
    const book: ProviderBook = {
      ref: '',
      title: tagText(e, 'title') || 'Sem título',
      author,
      language: tagText(e, 'dc:language') || tagText(e, 'dcterms:language'),
      year: Number.isFinite(year) ? year : undefined,
      description: (tagText(e, 'summary') || tagText(e, 'content')).slice(0, 1000) || undefined,
      cover,
      files,
    };
    book.ref = encodeRef(book);
    out.push(book);
  }
  return out;
}

/** O `ref` de uma fonte OPDS carrega o próprio livro: não há API para consultar um item sozinho. */
export function encodeRef(b: ProviderBook): string {
  const payload = { t: b.title, a: b.author, l: b.language, y: b.year, d: b.description?.slice(0, 400), c: b.cover, f: b.files.map((f) => [f.format, f.url, f.size]) };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

export function decodeRef(ref: string): ProviderBook {
  if (ref.length > 6000) throw new NetError('type', 'Identificador inválido.');
  try {
    const p = JSON.parse(Buffer.from(ref, 'base64url').toString('utf8')) as { t: string; a: string; l: string; y?: number; d?: string; c?: string; f: [BookFormat, string, number?][] };
    if (!p.t || !Array.isArray(p.f) || p.f.length === 0) throw new Error('vazio');
    return {
      ref,
      title: String(p.t),
      author: String(p.a ?? ''),
      language: String(p.l ?? ''),
      year: p.y,
      description: p.d,
      cover: p.c,
      files: p.f.filter((f) => ['epub', 'pdf', 'cbz'].includes(f[0])).map(([format, url, size]) => ({ format, url: String(url), size })),
    };
  } catch {
    throw new NetError('type', 'Identificador inválido.');
  }
}

export const nextLink = (xml: string, base: string) => {
  const l = linksOf(xml).find((x) => x.rel === 'next' && x.href);
  return l ? abs(l.href, base) : null;
};

/** Endereço de busca do feed: `rel="search"` direto (Atom com {searchTerms}) ou via descrição OpenSearch. */
async function searchTemplate(xml: string, base: string, ctx: { fetchText: (u: string) => Promise<string> }): Promise<string | null> {
  const link = linksOf(xml).find((l) => l.rel === 'search' && l.href);
  if (!link) return null;
  const href = abs(link.href, base);
  if (/\{searchTerms\}/i.test(decodeURIComponent(href)) || /atom/i.test(link.type ?? '')) return href;
  try {
    const desc = await ctx.fetchText(href); // descrição OpenSearch: <Url type="application/atom+xml" template="...">
    for (const m of desc.matchAll(/<Url\b([^>]*)\/?>/gi)) {
      const a = attrs(m[1]);
      if (/atom/i.test(a.type ?? '') && a.template) return abs(a.template, base);
    }
  } catch {
    /* sem busca: segue com o filtro local */
  }
  return null;
}

const fillTemplate = (tpl: string, q: string) => tpl.replace(/\{searchTerms\}|%7BsearchTerms%7D/gi, encodeURIComponent(q)).replace(/\{[^}]+\?\}|\{startPage\??\}/g, '');

export function opds(id: string, feedUrl: string, deps: NetDeps): Provider {
  const host = new URL(feedUrl).hostname;
  const hosts = [`=${host}`];
  const net = { hosts, allowPrivate: true };
  const get = (u: string) => fetchText(u, net, deps);

  return {
    id,
    name: id,
    description: `Catálogo OPDS em ${host}.`,
    kind: 'opds',
    hosts,
    allowPrivate: true,

    async search(query, page, filters: SearchFilters = {}) {
      const q = query.trim();
      let url = feedUrl;
      let xml = await get(url);
      let templated = false;
      if (q) {
        const tpl = await searchTemplate(xml, url, { fetchText: get });
        if (tpl) {
          url = fillTemplate(tpl, q);
          xml = await get(url);
          templated = true;
        }
      }
      for (let i = 1; i < page; i++) {
        const next = nextLink(xml, url);
        if (!next) return { items: [], hasMore: false };
        url = next;
        xml = await get(url);
      }
      let items = parseOpdsEntries(xml, url);
      if (q && !templated) {
        const n = q.toLowerCase();
        items = items.filter((b) => `${b.title} ${b.author}`.toLowerCase().includes(n)); // catálogo sem busca: filtra esta página
      }
      return { items: filterSearchItems(items, filters), hasMore: !!nextLink(xml, url) };
    },

    async resolve(ref) {
      return decodeRef(ref);
    },
  };
}
