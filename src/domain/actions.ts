import { docStore } from '@/data/docStore';
import { getDeviceId } from '@/data/server/session';
import { events } from '@/core/events';
import { dayKey, uid } from '@/core/date';
import type { Book, Collection, Note, ReadingSession } from './types';

/** Nomes das coleções do domínio. Um módulo que usa uma delas a declara em `collections`. */
export const COLL = {
  books: 'books',
  notes: 'notes',
  sessions: 'sessions',
  collections: 'collections',
} as const;

/**
 * Operações de escrita sobre o domínio. Ficam aqui (e não dentro de uma tela) para qualquer
 * módulo poder usá-las sem importar outro módulo, e para os eventos saírem sempre do mesmo lugar.
 */

export function setProgress(book: Book, read: number) {
  const next = Math.max(0, Math.min(book.pages, Math.round(read)));
  const now = Date.now();
  const updated: Book = {
    ...book,
    read: next,
    lastReadAt: now,
    finishedAt: book.pages > 0 && next >= book.pages ? (book.finishedAt ?? now) : undefined,
  };
  return docStore.put(COLL.books, updated);
}

/** Corrige o total de páginas quando o motor descobre o número real (PDF) ou refina a estimativa (EPUB). */
export function setPages(book: Book, pages: number) {
  if (pages <= 0 || pages === book.pages) return Promise.resolve();
  return docStore.put(COLL.books, { ...book, pages, read: Math.min(book.read, pages) });
}

export function toggleFavorite(book: Book) {
  return docStore.put(COLL.books, { ...book, favorite: !book.favorite });
}

export async function addNote(input: Pick<Note, 'bookId' | 'kind' | 'quote' | 'page'> & { text?: string }) {
  const note: Note = { id: uid('n_'), createdAt: Date.now(), ...input };
  await docStore.put(COLL.notes, note);
  events.emit('note:created', { noteId: note.id, bookId: note.bookId });
  return note;
}

export function removeNote(id: string) {
  return docStore.remove(COLL.notes, id);
}

/** Soma ao registro do dia (um documento por livro, por dia e por aparelho, para o servidor somar os aparelhos). */
export async function logSession(bookId: string, minutes: number, pages: number) {
  const day = dayKey();
  const deviceId = getDeviceId();
  const id = `${day}-${bookId}-${deviceId}`;
  const prev = docStore.get<ReadingSession>(COLL.sessions, id);
  const session: ReadingSession = {
    id,
    deviceId,
    bookId,
    day,
    minutes: (prev?.minutes ?? 0) + minutes,
    pages: (prev?.pages ?? 0) + pages,
  };
  await docStore.put(COLL.sessions, session);
  events.emit('session:logged', { bookId, minutes, pages });
}

// ---------- coleções ----------

const COLLECTION_COLORS: [string, string][] = [
  ['#C8372D', '#F5EFE6'],
  ['#E9E2D6', '#0E0E0F'],
  ['#2A1416', '#E0A458'],
  ['#16202E', '#9DB3CF'],
  ['#3A0F14', '#E9E2D6'],
];

export async function createCollection(name: string, bookIds: string[] = []): Promise<Collection> {
  const count = docStore.snapshot<Collection>(COLL.collections).length;
  const [color, onColor] = COLLECTION_COLORS[count % COLLECTION_COLORS.length];
  const col: Collection = { id: uid('col'), name: name.trim().slice(0, 40), bookIds, color, onColor };
  await docStore.put(COLL.collections, col);
  return col;
}

export function renameCollection(col: Collection, name: string) {
  return docStore.put(COLL.collections, { ...col, name: name.trim().slice(0, 40) });
}

export function deleteCollection(col: Collection) {
  return docStore.remove(COLL.collections, col.id);
}

/** Liga ou desliga um livro numa coleção (sem repetir). */
export function setBookInCollection(col: Collection, bookId: string, inside: boolean) {
  const has = col.bookIds.includes(bookId);
  if (inside === has) return Promise.resolve();
  const bookIds = inside ? [...col.bookIds, bookId] : col.bookIds.filter((id) => id !== bookId);
  return docStore.put(COLL.collections, { ...col, bookIds });
}
