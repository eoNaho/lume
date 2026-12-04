import type { ProviderBook } from './types.js';

/**
 * Busca em todas as fontes numa lista só: ordena pela relevância para o que foi digitado (título exato, começo do
 * título, palavras no título, depois no autor), dá preferência ao que dá para baixar e respeita a ordem de cada
 * fonte como desempate. A mesma obra em várias fontes vira um resultado só (o melhor), com as outras em `also`.
 * Puro: testado em `test/merge.test.ts`.
 */

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Título sem subtítulo: "Dom Casmurro: edição comentada" → "dom casmurro". */
const mainTitle = (title: string) => norm(title.split(/\s*[:(\[]|\s+[-–—]\s+/)[0] || title);

const authorTokens = (author: string) => new Set(norm(author).split(' ').filter((w) => w.length > 2));

export function relevance(query: string, book: Pick<ProviderBook, 'title' | 'author'>): number {
  const q = norm(query);
  if (!q) return 0;
  const title = norm(book.title);
  const main = mainTitle(book.title);
  if (title === q || main === q) return 100;
  if (title.startsWith(q)) return 75;
  if (title.includes(q)) return 60;
  const words = q.split(' ').filter((w) => w.length > 1);
  if (!words.length) return 0;
  const titleWords = new Set(title.split(' '));
  const all = new Set([...titleWords, ...norm(book.author).split(' ')]);
  if (words.every((w) => titleWords.has(w))) return 50;
  if (words.every((w) => all.has(w))) return 40;
  return Math.round((words.filter((w) => all.has(w) || [...all].some((a) => a.startsWith(w))).length / words.length) * 30);
}

const downloadable = (b: ProviderBook) => b.canDownload !== false;

function score(query: string, book: ProviderBook, index: number) {
  return relevance(query, book) + (downloadable(book) ? 20 : 0) + (book.cover ? 2 : 0) + Math.min(book.files.length, 3) - index * 1.5;
}

/** Mesma obra: título principal igual e autores com um nome em comum (ou um deles sem autor). */
function sameWork(a: ProviderBook, b: ProviderBook) {
  if (mainTitle(a.title) !== mainTitle(b.title) || !mainTitle(a.title)) return false;
  const ta = authorTokens(a.author);
  const tb = authorTokens(b.author);
  if (!ta.size || !tb.size) return true;
  for (const t of ta) if (tb.has(t)) return true;
  return false;
}

export interface Merged<P> {
  provider: P;
  book: ProviderBook;
  also: { provider: P; book: ProviderBook }[];
}

export function mergeSearch<P>(query: string, sources: { provider: P; items: ProviderBook[] }[]): Merged<P>[] {
  const all = sources.flatMap((s, si) => s.items.map((book, index) => ({ provider: s.provider, book, score: score(query, book, index), order: index * sources.length + si })));
  // melhor primeiro; empate fica na ordem intercalada das fontes
  all.sort((a, b) => b.score - a.score || a.order - b.order);
  const out: Merged<P>[] = [];
  for (const item of all) {
    const twin = out.find((m) => m.provider !== item.provider && sameWork(m.book, item.book) && !m.also.some((x) => x.provider === item.provider));
    if (twin) twin.also.push({ provider: item.provider, book: item.book });
    else out.push({ provider: item.provider, book: item.book, also: [] });
  }
  return out;
}
