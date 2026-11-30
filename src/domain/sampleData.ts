import type { Book, Bookmark, Collection, Note, ReadingSession } from './types';

/**
 * Limpeza dos dados de exemplo (livros, notas, coleções e sessões fictícios) que versões antigas gravavam na
 * primeira abertura. Os livros de exemplo tinham ids `b1` a `b12`; os livros reais usam `bk…` (importados, CSV),
 * então o id basta para separar uns dos outros.
 */

/** Ids dos livros de exemplo: b1 a b12. */
export const isSampleBookId = (id: string) => /^b(?:[1-9]|1[0-2])$/.test(id);

/** Coleções de exemplo: c1 a c4 (as da pessoa nascem com id `col…`). */
const isSampleCollectionId = (id: string) => /^c[1-4]$/.test(id);

export interface SampleData {
  books: readonly Book[];
  notes: readonly Note[];
  bookmarks: readonly Bookmark[];
  sessions: readonly ReadingSession[];
  collections: readonly Collection[];
}

export interface PurgePlan {
  books: string[];
  notes: string[];
  bookmarks: string[];
  sessions: string[];
  /** Coleções de exemplo que ficaram vazias. */
  collectionsToDelete: string[];
  /** Coleções da pessoa (ou de exemplo com livro real dentro) que só perdem os livros de exemplo. */
  collectionsToStrip: { id: string; bookIds: string[] }[];
}

export const isEmptyPlan = (p: PurgePlan) =>
  p.books.length + p.notes.length + p.bookmarks.length + p.sessions.length + p.collectionsToDelete.length + p.collectionsToStrip.length === 0;

export function planSamplePurge(d: SampleData): PurgePlan {
  // um livro é de exemplo pelo formato (o que as versões antigas gravavam) ou pelo id
  const sample = (bookId: string) => isSampleBookId(bookId);
  const sampleBookIds = new Set([...d.books.filter((b) => b.format === ('sample' as Book['format']) || sample(b.id)).map((b) => b.id)]);
  const isSample = (bookId: string) => sampleBookIds.has(bookId) || sample(bookId);

  const collectionsToDelete: string[] = [];
  const collectionsToStrip: PurgePlan['collectionsToStrip'] = [];
  for (const c of d.collections) {
    const kept = c.bookIds.filter((id) => !isSample(id));
    if (kept.length === c.bookIds.length) continue;
    if (kept.length === 0 && isSampleCollectionId(c.id)) collectionsToDelete.push(c.id);
    else collectionsToStrip.push({ id: c.id, bookIds: kept });
  }

  return {
    books: d.books.filter((b) => isSample(b.id)).map((b) => b.id),
    notes: d.notes.filter((n) => isSample(n.bookId)).map((n) => n.id),
    bookmarks: d.bookmarks.filter((m) => isSample(m.bookId)).map((m) => m.id),
    sessions: d.sessions.filter((s) => isSample(s.bookId)).map((s) => s.id),
    collectionsToDelete,
    collectionsToStrip,
  };
}
