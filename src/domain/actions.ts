import { docStore } from '@/data/docStore';
import { getDeviceId } from '@/data/server/session';
import { events } from '@/core/events';
import { dayKey, uid } from '@/core/date';
import { canMoveCollection, collectionPath } from './collections';
import { mergeBookMeta, type MetaPatch } from './meta';
import { parseClippings, planClippings } from '@/data/importClippings';
import { finishedAtFor, mergeProgress, type ReadingProgress } from './progress';
import { pdfMetaPatch, type PdfInfo } from './pdfMeta';
import { LISTENING_COLLECTION, audioProgress, totalDuration, type ListeningPosition } from './audiobook';
import { planSamplePurge } from './sampleData';
import { findIsbnDuplicate } from '@/data/books/duplicates';
import { normalizeIsbn } from '@/data/books/isbn';
import { planBookBatch, planBookBatchUndo, type BatchSnapshot, type BookBatchAction } from './bookBatch';
import { normalizeShelfFilter, SMART_SHELVES_COLLECTION } from './shelves';
import { makeReadingReminder, READING_REMINDERS } from './readingReminder';
import type { Book, Bookmark, ComicView, Collection, Note, VocabWord, ReadingPosition, ReadingReminder, ReadingSession, ShelfFilter, SmartShelf } from './types';

/** Nomes das coleções do domínio. Um módulo que usa uma delas a declara em `collections`. */
export const COLL = {
  books: 'books',
  notes: 'notes',
  sessions: 'sessions',
  collections: 'collections',
  bookmarks: 'bookmarks',
  readingReminders: READING_REMINDERS,
  vocabulary: 'vocabulary',
  /** Progresso de leitura por livro (id = id do livro). Veja `progress.ts`. */
  progress: 'progress',
  /** Ajustes de leitura "só neste livro" (id = id do livro). Veja `readerSettings.ts`. */
  readerSettings: 'readerSettings',
  /** Posição exata no audiolivro (id = id do livro). Veja `audiobook.ts`. */
  listening: LISTENING_COLLECTION,
  shelves: SMART_SHELVES_COLLECTION,
  discoverDismissed: 'discoverDismissed',
} as const;

export interface DismissedRecommendation {
  id: string;
  title: string;
  author: string;
  dismissedAt: number;
}

export function dismissRecommendation(input: { id: string; title: string; author: string }) {
  const doc: DismissedRecommendation = {
    id: input.id,
    title: input.title,
    author: input.author,
    dismissedAt: Date.now(),
  };
  return docStore.put(COLL.discoverDismissed, doc);
}

export function restoreDismissedRecommendation(id: string) {
  return docStore.remove(COLL.discoverDismissed, id);
}

export async function saveSmartShelf(name: string, filter: ShelfFilter, id?: string): Promise<SmartShelf> {
  const cleanName = name.trim().slice(0, 60);
  const cleanFilter = normalizeShelfFilter(filter);
  if (!cleanName || !Object.keys(cleanFilter).length) throw new Error('Informe um nome e pelo menos um filtro.');
  if (id && !docStore.get<SmartShelf>(COLL.shelves, id)) throw new Error('Esta prateleira foi removida.');
  const shelf: SmartShelf = { id: id ?? uid('shelf'), name: cleanName, filter: cleanFilter };
  await docStore.put(COLL.shelves, shelf);
  return shelf;
}

export function removeSmartShelf(id: string) {
  return docStore.remove(COLL.shelves, id);
}

/** Livros com o progresso aplicado (o mesmo que `booksSnapshot`, sem depender do módulo de hooks). */
const currentBooks = () => mergeProgress(docStore.snapshot<Book>(COLL.books), docStore.snapshot<ReadingProgress>(COLL.progress));

const batchSnapshot = (): BatchSnapshot => ({
  books: currentBooks(),
  collections: docStore.snapshot<Collection>(COLL.collections),
  notes: docStore.snapshot<Note>(COLL.notes),
  bookmarks: docStore.snapshot<Bookmark>(COLL.bookmarks),
  readingReminders: docStore.snapshot<ReadingReminder>(COLL.readingReminders),
});

export async function applyToMany(ids: readonly string[], action: BookBatchAction) {
  const plan = planBookBatch(batchSnapshot(), ids, action, Date.now());
  await docStore.writeBatch(plan.changes.map(({ collection, before, after }) => after
    ? { collection: COLL[collection], doc: after } : { collection: COLL[collection], id: before.id }));
  return {
    count: plan.count,
    deletedBooks: plan.deletedBooks,
    undo: async () => {
      const writes = planBookBatchUndo(batchSnapshot(), plan);
      await docStore.writeBatch(writes.map(({ collection, doc }) => ({ collection: COLL[collection], doc })));
      return { restored: writes.length, total: plan.changes.length };
    },
  };
}

export async function addIsbnBook(input: { isbn: string; title: string; author: string; pages: number; genre?: string; thumb?: string }) {
  const isbn = normalizeIsbn(input.isbn);
  if (!isbn || !input.title.trim()) throw new Error('Os dados desta edição não são válidos.');
  const duplicate = findIsbnDuplicate(docStore.snapshot<Book>(COLL.books), { ...input, isbn });
  if (duplicate) return { book: duplicate, created: false };
  const book: Book = {
    id: uid('bk'), isbn, title: input.title, author: input.author, pages: input.pages, thumb: input.thumb,
    genre: input.genre ?? 'Importados', read: 0, rating: 0, description: '', format: 'epub',
    cover: { bg: '#1E2633', fg: '#C8372D', shape: 'arch' },
    addedAt: Date.now(),
  };
  await docStore.put(COLL.books, book);
  return { book, created: true };
}

/**
 * Salva um livro recomendado do Descobrir na estante do usuário (já na fila "Quero ler"),
 * evitando duplicatas por ISBN ou título/autor normalizado.
 */
export async function addRecommendedBook(input: {
  title: string;
  author: string;
  genre: string;
  pages?: number;
  isbn?: string;
  description?: string;
  thumb?: string;
  queue?: boolean;
}) {
  const cleanTitle = input.title.trim();
  const cleanAuthor = input.author.trim() || 'Autor desconhecido';
  if (!cleanTitle) throw new Error('Título do livro inválido.');

  const isbn = input.isbn ? normalizeIsbn(input.isbn) ?? undefined : undefined;
  const existing = docStore.snapshot<Book>(COLL.books);

  if (isbn) {
    const dupByIsbn = findIsbnDuplicate(existing, { isbn, title: cleanTitle, author: cleanAuthor });
    if (dupByIsbn) return { book: dupByIsbn, created: false };
  }

  const fold = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const key = `${fold(cleanTitle)}|${fold(cleanAuthor)}`;
  const dupByTitle = existing.find((b) => `${fold(b.title)}|${fold(b.author)}` === key);
  if (dupByTitle) return { book: dupByTitle, created: false };

  const now = Date.now();
  const book: Book = {
    id: uid('bk'),
    isbn,
    title: cleanTitle,
    author: cleanAuthor,
    genre: input.genre.trim() || 'Ficção',
    pages: input.pages && input.pages > 0 ? Math.round(input.pages) : 0,
    read: 0,
    rating: 0,
    description: input.description?.trim() ?? '',
    cover: { bg: '#172431', fg: '#EAE3D7', shape: 'arch' },
    thumb: input.thumb,
    format: 'epub',
    queuedAt: input.queue === false ? undefined : now,
    addedAt: now,
  };
  await docStore.put(COLL.books, book);
  return { book, created: true };
}

/**
 * Operações de escrita sobre o domínio. Ficam aqui (e não dentro de uma tela) para qualquer
 * módulo poder usá-las sem importar outro módulo, e para os eventos saírem sempre do mesmo lugar.
 */

/**
 * Página lida. Grava só o documento de progresso; o livro só é regravado quando o término muda
 * (chegou ao fim ou voltou antes dele), que é raro. Assim ler não sobrescreve edições de outro aparelho.
 */
export async function setProgress(book: Book, read: number) {
  const next = Math.max(0, Math.min(book.pages, Math.round(read)));
  const now = Date.now();
  await docStore.put<ReadingProgress>(COLL.progress, { id: book.id, read: next, lastReadAt: now });
  const finishedAt = finishedAtFor(book, next, now);
  if (finishedAt !== book.finishedAt) await docStore.put(COLL.books, { ...book, read: next, lastReadAt: now, finishedAt });
}

/** Corrige o total de páginas quando o motor descobre o número real (PDF) ou refina a estimativa (EPUB). */
export function setPages(book: Book, pages: number) {
  if (pages <= 0 || pages === book.pages) return Promise.resolve();
  return docStore.put(COLL.books, { ...book, pages, read: Math.min(book.read, pages) });
}

export function toggleFavorite(book: Book) {
  return docStore.put(COLL.books, { ...book, favorite: !book.favorite });
}

/** Põe o livro no fim da fila "quero ler" ou tira dela. */
export function setQueued(book: Book, queued: boolean) {
  return docStore.put(COLL.books, { ...book, queuedAt: queued ? Date.now() : undefined });
}

/** Guarda uma palavra no vocabulário. A mesma palavra (sem diferenciar maiúscula) vira um registro só, com a definição mais recente. */
export async function saveWord(input: Pick<VocabWord, 'word' | 'definition' | 'bookId' | 'context'>) {
  const key = input.word.trim().toLowerCase();
  const old = docStore.snapshot<VocabWord>(COLL.vocabulary).find((w) => w.word.toLowerCase() === key);
  const word: VocabWord = { ...input, id: old?.id ?? uid('w_'), createdAt: old?.createdAt ?? Date.now() };
  await docStore.put(COLL.vocabulary, word);
  return word;
}

export function removeWord(id: string) {
  return docStore.remove(COLL.vocabulary, id);
}

/**
 * Destaques e notas do Kindle ("My Clippings.txt"). Só entram os livros que já estão na estante;
 * reimportar o mesmo arquivo não duplica. Devolve quantas notas entraram, quantas já existiam e os títulos sem livro.
 */
export async function importKindleClippings(text: string) {
  const plan = planClippings(parseClippings(text), currentBooks(), docStore.snapshot<Note>(COLL.notes));
  const now = Date.now();
  const notes: Note[] = plan.notes.map((n, i) => ({ id: uid('n_'), createdAt: now + i, ...n }));
  await docStore.writeBatch(notes.map((doc) => ({ collection: COLL.notes, doc })));
  return { added: notes.length, duplicates: plan.duplicates, missing: plan.missing };
}

export async function addNote(input: Pick<Note, 'bookId' | 'kind' | 'quote' | 'page' | 'chapter' | 'text' | 'color' | 'pdfRange'>) {
  const note: Note = { id: uid('n_'), createdAt: Date.now(), ...input };
  await docStore.put(COLL.notes, note);
  events.emit('note:created', { noteId: note.id, bookId: note.bookId });
  return note;
}

export function removeNote(id: string) {
  return docStore.remove(COLL.notes, id);
}

export function saveReadingReminder(bookId: string, text: string, position: ReadingPosition) {
  return docStore.put(COLL.readingReminders, makeReadingReminder(bookId, text, position));
}

export function removeReadingReminder(bookId: string) {
  return docStore.remove(COLL.readingReminders, bookId);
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

export async function createCollection(name: string, bookIds: string[] = [], parentId?: string): Promise<Collection> {
  const count = docStore.snapshot<Collection>(COLL.collections).length;
  const [color, onColor] = COLLECTION_COLORS[count % COLLECTION_COLORS.length];
  const parent = parentId ? docStore.get<Collection>(COLL.collections, parentId) : undefined;
  const col: Collection = { id: uid('col'), name: name.trim().slice(0, 40), bookIds, color, onColor, parentId: parent?.id };
  await docStore.put(COLL.collections, col);
  return col;
}

export function renameCollection(col: Collection, name: string) {
  const current = docStore.get<Collection>(COLL.collections, col.id);
  if (!current) return Promise.resolve();
  return docStore.put(COLL.collections, { ...current, name: name.trim().slice(0, 40) });
}

export async function moveCollection(id: string, parentId?: string) {
  const collections = new Map(docStore.snapshot<Collection>(COLL.collections).map((c) => [c.id, c]));
  const current = collections.get(id);
  if (!current || current.parentId === parentId) return;
  if (parentId && !canMoveCollection(collections, id, parentId)) throw new Error('Essa coleção não pode ser o destino.');
  await docStore.put(COLL.collections, { ...current, parentId });
}

/** Grava a posição de cada coleção irmã, na ordem dada. */
export async function reorderCollections(ids: readonly string[]) {
  for (const [order, id] of ids.entries()) {
    const current = docStore.get<Collection>(COLL.collections, id);
    if (current && current.order !== order) await docStore.put(COLL.collections, { ...current, order });
  }
}

export async function deleteCollection(col: Collection) {
  const collections = new Map(docStore.snapshot<Collection>(COLL.collections).map((c) => [c.id, c]));
  const parentId = collectionPath(collections, col.id).at(-2)?.id;
  for (const child of collections.values()) {
    if (child.parentId !== col.id || child.id === col.id) continue;
    const current = docStore.get<Collection>(COLL.collections, child.id);
    if (current?.parentId === col.id) await docStore.put(COLL.collections, { ...current, parentId });
  }
  await docStore.remove(COLL.collections, col.id);
}

/** Liga ou desliga um livro numa coleção (sem repetir). */
export function setBookInCollection(col: Collection, bookId: string, inside: boolean) {
  const current = docStore.get<Collection>(COLL.collections, col.id);
  if (!current) return Promise.resolve();
  const has = current.bookIds.includes(bookId);
  if (inside === has) return Promise.resolve();
  const bookIds = inside ? [...current.bookIds, bookId] : current.bookIds.filter((id) => id !== bookId);
  return docStore.put(COLL.collections, { ...current, bookIds });
}

// ---------- gerenciar livro ----------

/** Marca como lido (todas as páginas) ou volta ao zero. Não mexe nas sessões de leitura já registradas. */
export async function setFinished(book: Book, finished: boolean) {
  const now = Date.now();
  const read = finished ? book.pages : 0;
  // o progresso acompanha, senão um documento de progresso antigo voltaria a valer
  await docStore.put<ReadingProgress>(COLL.progress, { id: book.id, read, lastReadAt: now });
  if (finished) return docStore.put(COLL.books, { ...book, read, lastReadAt: now, finishedAt: book.finishedAt ?? now });
  return docStore.put(COLL.books, { ...book, read, lastReadAt: now, finishedAt: undefined });
}

export function setRating(book: Book, rating: number) {
  return docStore.put(COLL.books, { ...book, rating: Math.max(0, Math.min(5, rating)) });
}

/** Guarda a resenha do livro; texto vazio apaga. */
export function setReview(book: Book, text: string) {
  const review = text.trim().slice(0, 4000);
  return docStore.put(COLL.books, { ...book, review: review || undefined });
}

export type BookInfo = Pick<Book, 'title' | 'author' | 'genre' | 'pages' | 'description' | 'series' | 'seriesIndex' | 'tags'>;

/** Edita os dados do livro. Texto vazio de título/autor/gênero é ignorado; páginas nunca ficam abaixo do que já foi lido. */
export function updateBookInfo(book: Book, info: Partial<BookInfo>) {
  const pages = info.pages !== undefined && info.pages > 0 ? Math.round(info.pages) : book.pages;
  const next: Book = {
    ...book,
    title: info.title?.trim() || book.title,
    author: info.author?.trim() || book.author,
    genre: info.genre?.trim() || book.genre,
    description: info.description ?? book.description,
    // série e tags podem ser esvaziadas de propósito (string vazia / lista vazia)
    series: info.series !== undefined ? info.series.trim() || undefined : book.series,
    seriesIndex: info.series !== undefined && !info.series.trim() ? undefined : info.seriesIndex !== undefined ? info.seriesIndex || undefined : book.seriesIndex,
    tags: info.tags !== undefined ? (info.tags.length ? info.tags : undefined) : book.tags,
    pages,
    read: Math.min(book.read, pages),
  };
  return docStore.put(COLL.books, next);
}

/** O que `deleteBook` apagou, para `restoreBook` devolver. */
export interface DeletedBook {
  book: Book;
  notes: Note[];
  bookmarks: Bookmark[];
  collectionIds: string[];
  reminder?: ReadingReminder;
  progress?: ReadingProgress;
}

/** Apaga o livro, as notas dele e tira o livro das coleções. As horas lidas (sessões) ficam nas estatísticas. */
export async function deleteBook(book: Book): Promise<DeletedBook> {
  const notes = docStore.snapshot<Note>(COLL.notes).filter((n) => n.bookId === book.id);
  const cols = docStore.snapshot<Collection>(COLL.collections).filter((col) => col.bookIds.includes(book.id));
  const bookmarks = docStore.snapshot<Bookmark>(COLL.bookmarks).filter((m) => m.bookId === book.id);
  const reminder = docStore.get<ReadingReminder>(COLL.readingReminders, book.id);
  const progress = docStore.get<ReadingProgress>(COLL.progress, book.id);
  for (const n of notes) await docStore.remove(COLL.notes, n.id);
  for (const m of bookmarks) await docStore.remove(COLL.bookmarks, m.id);
  if (reminder) await removeReadingReminder(book.id);
  for (const col of cols) await setBookInCollection(col, book.id, false);
  if (progress) await docStore.remove(COLL.progress, book.id);
  await docStore.remove(COLL.books, book.id);
  return { book, notes, bookmarks, reminder, progress, collectionIds: cols.map((col) => col.id) };
}

/** Desfaz `deleteBook`: o livro, as notas, os marcadores e as coleções voltam como estavam. */
export async function restoreBook(d: DeletedBook) {
  await docStore.put(COLL.books, d.book);
  for (const n of d.notes) await docStore.put(COLL.notes, n);
  for (const m of d.bookmarks) await docStore.put(COLL.bookmarks, m);
  if (d.reminder) await docStore.put(COLL.readingReminders, d.reminder);
  if (d.progress) await docStore.put(COLL.progress, d.progress);
  for (const id of d.collectionIds) {
    const col = docStore.get<Collection>(COLL.collections, id);
    if (col) await setBookInCollection(col, d.book.id, true);
  }
}

// ---------- marcadores ----------

/** Marca uma página. Marcar de novo a mesma página não duplica. */
export async function addBookmark(bookId: string, page: number): Promise<Bookmark> {
  const p = Math.max(0, Math.round(page));
  const same = docStore.snapshot<Bookmark>(COLL.bookmarks).find((b) => b.bookId === bookId && b.page === p);
  if (same) return same;
  const mark: Bookmark = { id: uid('bm'), bookId, page: p, createdAt: Date.now() };
  await docStore.put(COLL.bookmarks, mark);
  return mark;
}

export function removeBookmark(id: string) {
  return docStore.remove(COLL.bookmarks, id);
}

/** Completa páginas, gênero e capa que faltam (veja `mergeBookMeta`). Devolve o que foi preenchido. */
export async function fillBookMeta(book: Book, patch: MetaPatch): Promise<string[]> {
  // a busca na internet demora: mescla no livro como ele está AGORA (nota, favorito, edições feitas enquanto esperava)
  // e não recria um livro que foi apagado nesse meio tempo
  const current = docStore.get<Book>(COLL.books, book.id);
  if (!current) return [];
  const { book: next, filled } = mergeBookMeta(current, patch);
  if (filled.length) await docStore.put(COLL.books, next);
  return filled;
}

/**
 * Aplica o que o pdf.js leu de um PDF (capa, título, autor, páginas) ao livro como ele está AGORA,
 * só onde falta algo. Devolve os campos preenchidos.
 */
export async function applyPdfMeta(bookId: string, info: PdfInfo): Promise<string[]> {
  const current = docStore.get<Book>(COLL.books, bookId);
  if (!current) return [];
  const patch = pdfMetaPatch(current, info);
  const keys = Object.keys(patch);
  if (keys.length) await docStore.put(COLL.books, { ...current, ...patch });
  return keys;
}

// ---------- quadrinhos ----------

/** Direção de leitura do quadrinho, só deste livro (mangá = direita para a esquerda). */
export async function setComicRtl(bookId: string, rtl: boolean) {
  const current = docStore.get<Book>(COLL.books, bookId);
  if (!current) return;
  await docStore.put(COLL.books, { ...current, comic: { ...current.comic, rtl } });
}

/** Páginas ou rolagem contínua (webtoon), só deste quadrinho. */
export async function setComicMode(bookId: string, mode: 'pages' | 'webtoon') {
  const current = docStore.get<Book>(COLL.books, bookId);
  if (!current) return;
  await docStore.put(COLL.books, { ...current, comic: { ...current.comic, mode } });
}

/** Uma página, duas lado a lado ou automático (duas só com o aparelho deitado), só deste quadrinho. */
export async function setComicView(bookId: string, view: ComicView) {
  const current = docStore.get<Book>(COLL.books, bookId);
  if (!current) return;
  await docStore.put(COLL.books, { ...current, comic: { ...current.comic, view } });
}

// ---------- audiolivro ----------

/** Onde a pessoa parou no audiolivro (faixa e segundos). Sincroniza; vence a gravação mais recente. */
export function saveListening(bookId: string, track: number, position: number) {
  return docStore.put<ListeningPosition>(COLL.listening, { id: bookId, track, position: Math.max(0, Math.round(position * 10) / 10), updatedAt: Date.now() });
}

/**
 * O player descobriu a duração de uma faixa (MP3 não informa nas tags): guarda no livro e, quando todas
 * são conhecidas, acerta o total em minutos. Só grava se mudou mais de um segundo.
 */
export async function setAudioTrackDuration(bookId: string, index: number, duration: number) {
  const current = docStore.get<Book>(COLL.books, bookId);
  const tracks = current?.audio?.tracks;
  if (!current || !tracks?.[index] || !(duration > 0)) return;
  if (Math.abs((tracks[index].duration ?? 0) - duration) < 1) return;
  const next = tracks.map((t, i) => (i === index ? { ...t, duration } : t));
  const total = totalDuration(next);
  await docStore.put(COLL.books, { ...current, audio: { ...current.audio!, tracks: next }, ...(total ? { pages: audioProgress(0, total).pages } : {}) });
}

// ---------- dados de exemplo antigos ----------

/** Apaga os livros, notas, marcadores, sessões e coleções fictícios que versões antigas gravavam. Devolve quantos itens saíram. */
export async function purgeSampleData(): Promise<number> {
  const plan = planSamplePurge({
    books: docStore.snapshot<Book>(COLL.books),
    notes: docStore.snapshot<Note>(COLL.notes),
    bookmarks: docStore.snapshot<Bookmark>(COLL.bookmarks),
    sessions: docStore.snapshot<ReadingSession>(COLL.sessions),
    collections: docStore.snapshot<Collection>(COLL.collections),
  });
  for (const id of plan.books) await docStore.remove(COLL.books, id);
  for (const id of plan.notes) await docStore.remove(COLL.notes, id);
  for (const id of plan.bookmarks) await docStore.remove(COLL.bookmarks, id);
  for (const id of plan.sessions) await docStore.remove(COLL.sessions, id);
  for (const id of plan.collectionsToDelete) await docStore.remove(COLL.collections, id);
  for (const { id, bookIds } of plan.collectionsToStrip) {
    const col = docStore.get<Collection>(COLL.collections, id);
    if (col) await docStore.put(COLL.collections, { ...col, bookIds });
  }
  return (
    plan.books.length + plan.notes.length + plan.bookmarks.length + plan.sessions.length +
    plan.collectionsToDelete.length + plan.collectionsToStrip.length
  );
}
