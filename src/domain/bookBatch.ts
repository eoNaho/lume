import type { ReadingProgress } from './progress';
import type { ListeningPosition } from './audiobook';
import { parseTags } from './tags';
import { statusOf, type Book, type Bookmark, type Collection, type Note, type ReadingReminder } from './types';

export type BookBatchAction =
  | { kind: 'genre'; value: string }
  | { kind: 'author' | 'series'; value: string }
  | { kind: 'tags'; value: string; include: boolean }
  | { kind: 'collection'; id: string; include: boolean }
  | { kind: 'favorite'; value: boolean }
  | { kind: 'queue'; value: boolean }
  | { kind: 'delete' };

export interface BatchSnapshot {
  books: readonly Book[];
  progress: readonly ReadingProgress[];
  listening: readonly ListeningPosition[];
  collections: readonly Collection[];
  notes: readonly Note[];
  bookmarks: readonly Bookmark[];
  readingReminders: readonly ReadingReminder[];
}
type CollectionName = keyof BatchSnapshot;
type BatchDocument = BatchSnapshot[CollectionName][number];
type Change = { collection: CollectionName; before: BatchDocument; after?: BatchDocument };
export interface BookBatchPlan {
  action: BookBatchAction;
  count: number;
  changes: Change[];
  deletedBooks: Book[];
}

const sameTags = (a: readonly string[] = [], b: readonly string[] = []) =>
  a.length === b.length && a.every((tag, index) => tag === b[index]);

function changeBook(book: Book, action: BookBatchAction, now: number): Book | undefined {
  switch (action.kind) {
    case 'author': {
      const value = action.value.trim().slice(0, 120);
      return value && value !== book.author ? { ...book, author: value } : undefined;
    }
    case 'series': {
      const value = action.value.trim().slice(0, 120);
      return value && value !== book.series ? { ...book, series: value } : undefined;
    }
    case 'genre': {
      const genre = action.value.trim().slice(0, 60);
      return genre && genre !== book.genre ? { ...book, genre } : undefined;
    }
    case 'tags': {
      const wanted = parseTags(action.value);
      if (!wanted.length) return undefined;
      const keys = new Set(wanted.map((tag) => tag.toLowerCase()));
      const tags = action.include ? parseTags([...(book.tags ?? []), ...wanted].join(','))
        : (book.tags ?? []).filter((tag) => !keys.has(tag.toLowerCase()));
      return sameTags(book.tags, tags) ? undefined : { ...book, tags: tags.length ? tags : undefined };
    }
    case 'favorite':
      return !!book.favorite === action.value ? undefined : { ...book, favorite: action.value };
    case 'queue':
      if (action.value) return statusOf(book) === 'unread' && book.queuedAt === undefined ? { ...book, queuedAt: now } : undefined;
      return book.queuedAt === undefined ? undefined : { ...book, queuedAt: undefined };
    default:
      return undefined;
  }
}

export function planBookBatch(snapshot: BatchSnapshot, ids: readonly string[], action: BookBatchAction, now: number): BookBatchPlan {
  const requested = new Set(ids);
  const books = snapshot.books.filter((book) => requested.has(book.id));
  const selected = new Set(books.map((book) => book.id));
  const changes: Change[] = [];
  const affected = new Set<string>();
  const editCollection = (before: Collection, bookIds: string[]) => {
    changes.push({ collection: 'collections', before, after: { ...before, bookIds } });
  };

  if (action.kind === 'delete') {
    for (const book of books) changes.push({ collection: 'books', before: book });
    for (const collection of snapshot.collections) {
      const remaining = collection.bookIds.filter((id) => !selected.has(id));
      if (remaining.length !== collection.bookIds.length) editCollection(collection, remaining);
    }
    for (const name of ['progress', 'listening'] as const) {
      for (const doc of snapshot[name]) {
        if (selected.has(doc.id)) changes.push({ collection: name, before: doc });
      }
    }
    for (const name of ['notes', 'bookmarks', 'readingReminders'] as const) {
      for (const doc of snapshot[name]) {
        if (selected.has(doc.bookId)) changes.push({ collection: name, before: doc });
      }
    }
  } else if (action.kind === 'collection') {
    const collection = snapshot.collections.find((col) => col.id === action.id);
    if (!collection) throw new Error('A coleção não existe mais.');
    const members = new Set(collection.bookIds);
    for (const id of selected) {
      if (members.has(id) === action.include) continue;
      affected.add(id);
      if (action.include) members.add(id);
      else members.delete(id);
    }
    if (affected.size) editCollection(collection, [...members]);
  } else {
    for (const before of books) {
      const after = changeBook(before, action, now);
      if (!after) continue;
      affected.add(before.id);
      changes.push({ collection: 'books', before, after });
    }
  }

  const deletedBooks = action.kind === 'delete' ? books : [];
  return { action, changes, deletedBooks, count: action.kind === 'delete' ? deletedBooks.length : affected.size };
}

function undoBook(before: Book, after: Book, current: Book, action: BookBatchAction): Book | undefined {
  switch (action.kind) {
    case 'author': return current.author === after.author ? { ...current, author: before.author } : undefined;
    case 'series': return current.series === after.series ? { ...current, series: before.series } : undefined;
    case 'genre': return current.genre === after.genre ? { ...current, genre: before.genre } : undefined;
    case 'tags': return sameTags(current.tags, after.tags) ? { ...current, tags: before.tags } : undefined;
    case 'favorite': return current.favorite === after.favorite ? { ...current, favorite: before.favorite } : undefined;
    case 'queue': return current.queuedAt === after.queuedAt ? { ...current, queuedAt: before.queuedAt } : undefined;
    default: return undefined;
  }
}

function undoCollection(before: Collection, after: Collection, current: Collection, eligible: ReadonlySet<string>) {
  const beforeIds = new Set(before.bookIds);
  const afterIds = new Set(after.bookIds);
  const ids = current.bookIds.filter((id) => beforeIds.has(id) || !afterIds.has(id) || !eligible.has(id));
  const members = new Set(ids);
  for (const [index, id] of before.bookIds.entries()) {
    if (!afterIds.has(id) && eligible.has(id) && !members.has(id)) {
      ids.splice(Math.min(index, ids.length), 0, id);
      members.add(id);
    }
  }
  return ids.length !== current.bookIds.length || ids.some((id, i) => id !== current.bookIds[i])
    ? { ...current, bookIds: ids } : undefined;
}

/** Desfaz apenas os campos tocados e preserva alterações independentes feitas depois do lote. */
export function planBookBatchUndo(snapshot: BatchSnapshot, plan: BookBatchPlan): { collection: CollectionName; doc: BatchDocument }[] {
  const maps = Object.fromEntries(Object.entries(snapshot).map(([name, docs]: [string, readonly BatchDocument[]]) =>
    [name, new Map(docs.map((doc) => [doc.id, doc]))])) as Record<CollectionName, Map<string, BatchDocument>>;
  const restoreIds = new Set(plan.deletedBooks.map((book) => book.id).filter((id) => !maps.books.has(id)));
  const eligible = plan.action.kind === 'delete' ? restoreIds : new Set(maps.books.keys());
  const writes: { collection: CollectionName; doc: BatchDocument }[] = [];
  for (const { collection, before, after } of plan.changes) {
    const current = maps[collection].get(before.id);
    let doc: BatchDocument | undefined;
    if (!after) {
      const bookId = 'bookId' in before ? before.bookId : before.id;
      if (!current && restoreIds.has(bookId)) doc = before;
    } else if (current && collection === 'books') {
      doc = undoBook(before as Book, after as Book, current as Book, plan.action);
    } else if (current && collection === 'collections') {
      doc = undoCollection(before as Collection, after as Collection, current as Collection, eligible);
    }
    if (doc) writes.push({ collection, doc });
  }
  return writes;
}
