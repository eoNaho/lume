import { NetError, fetchJson, type NetDeps } from './net.js';
import { filterSearchItems } from './filters.js';
import type { Provider, ProviderBook, SearchFilters } from './types.js';

/**
 * Project Gutenberg, pela API aberta Gutendex (https://gutendex.com): obras em domínio público, em EPUB.
 */

const API = 'https://gutendex.com/books';
const HOSTS = ['gutendex.com', 'gutenberg.org'];

interface GutendexBook {
  id: number;
  title: string;
  authors?: { name: string; birth_year?: number | null; death_year?: number | null }[];
  languages?: string[];
  subjects?: string[];
  bookshelves?: string[];
  formats?: Record<string, string>;
}

/** "Austen, Jane" → "Jane Austen". Nomes sem vírgula ficam como estão. */
export function naturalName(name: string): string {
  const m = /^([^,]+),\s*(.+)$/.exec(name.trim());
  return m ? `${m[2].trim()} ${m[1].trim()}` : name.trim();
}

export function mapGutendex(b: GutendexBook): ProviderBook | null {
  const epub = b.formats?.['application/epub+zip'];
  if (!epub) return null;
  const shelf = b.bookshelves?.[0]?.replace(/^Category:\s*/i, '').trim();
  const subject = b.subjects?.[0]?.split(' -- ')[0]?.trim();
  return {
    ref: String(b.id),
    title: b.title.trim(),
    author: (b.authors ?? []).map((a) => naturalName(a.name)).join('; '),
    language: b.languages?.[0] ?? '',
    genre: shelf || subject || undefined,
    cover: b.formats?.['image/jpeg'],
    files: [{ format: 'epub', url: epub }],
  };
}

export function gutenberg(deps: NetDeps): Provider {
  const net = { hosts: HOSTS, allowPrivate: false };
  return {
    id: 'gutenberg',
    name: 'Project Gutenberg',
    description: 'Obras em domínio público, em EPUB.',
    kind: 'builtin',
    hosts: HOSTS,
    allowPrivate: false,

    async search(query, page, filters: SearchFilters = {}) {
      if (filters.format && filters.format !== 'epub') return { items: [], hasMore: false };
      const q = new URLSearchParams({ page: String(Math.max(1, page)) });
      if (query.trim()) q.set('search', query.trim());
      if (filters.language) q.set('languages', filters.language);
      const data = await fetchJson<{ results?: GutendexBook[]; next?: string | null }>(`${API}?${q}`, net, deps);
      const items = filterSearchItems((data.results ?? []).map(mapGutendex).filter((x): x is ProviderBook => !!x), filters);
      return { items, hasMore: !!data.next };
    },

    async resolve(ref) {
      if (!/^\d{1,9}$/.test(ref)) throw new NetError('type', 'Identificador inválido.');
      const book = mapGutendex(await fetchJson<GutendexBook>(`${API}/${ref}`, net, deps));
      if (!book) throw new NetError('type', 'Este livro não tem EPUB no Project Gutenberg.');
      return book;
    },
  };
}
