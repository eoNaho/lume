/**
 * Dados de livro da Open Library (https://openlibrary.org/dev/docs/api/search), sem chave de API.
 * Aqui só há código puro (montar a URL e escolher o melhor resultado); a rede fica no módulo que usa.
 */

export interface OnlineMeta {
  pages?: number;
  genre?: string;
  /** Capa: id da Open Library, para montar a URL com `coverUrl`. */
  coverId?: number;
  year?: number;
}

interface SearchDoc {
  title?: string;
  author_name?: string[];
  cover_i?: number;
  number_of_pages_median?: number;
  subject?: string[];
  first_publish_year?: number;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function searchUrl(title: string, author: string): string {
  const q = new URLSearchParams({
    title: title.trim(),
    limit: '5',
    fields: 'title,author_name,cover_i,number_of_pages_median,subject,first_publish_year',
  });
  if (author.trim()) q.set('author', author.trim());
  return `https://openlibrary.org/search.json?${q.toString()}`;
}

export const coverUrl = (coverId: number) => `https://covers.openlibrary.org/b/id/${coverId}-M.jpg?default=false`;

/** Assuntos genéricos demais para servirem de gênero. */
const GENERIC = /^(accessible book|protected daisy|in library|large type books|lending library|internet archive wishlist|fiction|nyt:.*|reading level.*)$/i;

/** O resultado que realmente é este livro (título igual, ou um contido no outro). Sem isso, não inventa. */
export function parseSearch(json: unknown, title: string): OnlineMeta | null {
  const docs = (json as { docs?: SearchDoc[] } | null)?.docs;
  if (!Array.isArray(docs)) return null;
  const want = fold(title);
  if (!want) return null;
  const doc = docs.find((d) => {
    const got = fold(d.title ?? '');
    return got && (got === want || got.includes(want) || want.includes(got));
  });
  if (!doc) return null;
  const subject = (doc.subject ?? []).find((s) => s && s.length <= 30 && !GENERIC.test(s));
  const meta: OnlineMeta = {
    pages: doc.number_of_pages_median && doc.number_of_pages_median > 0 ? doc.number_of_pages_median : undefined,
    genre: subject,
    coverId: doc.cover_i && doc.cover_i > 0 ? doc.cover_i : undefined,
    year: doc.first_publish_year,
  };
  return meta.pages || meta.genre || meta.coverId ? meta : null;
}
