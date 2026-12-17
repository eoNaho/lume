import { AppState } from 'react-native';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { create } from 'zustand';
import { events } from '@/core/events';
import {
  epubSearchChunks, matchExpression, pdfSearchChunks,
  SEARCH_RESULTS, SEARCH_SCHEMA, supportsLibrarySearch, txtFileSearchChunks,
  type SearchChunk, type SearchHit,
} from '@/data/books/librarySearch';
import { fileSource, openZipFile } from '@/data/books/source';
import { docStore } from '@/data/docStore';
import { localFileOf, useRemoteFiles } from '@/data/server/files';
import { COLL } from '@/domain/actions';
import type { Book } from '@/domain/types';
import * as Battery from 'expo-battery';
import { batteryAllowsIndexing } from './battery';
import { extractPdfPages } from './pdfExtractor';
import { booksSnapshot } from '@/domain/books';

interface IndexState {
  running: boolean;
  done: number;
  total: number;
  skipped: number;
  revision: number;
  error: boolean;
  checkedAt?: number;
  stale?: boolean;
  /** Esperando a bateria melhorar ou o aparelho ser ligado na tomada. */
  paused?: boolean;
}

export const useSearchIndex = create<IndexState>(() => ({
  running: false, done: 0, total: 0, skipped: 0, revision: 0, error: false,
}));

let database: Promise<SQLiteDatabase> | undefined;
const getDatabase = () => database ??= (async () => {
  const db = await openDatabaseAsync('search.db');
  try {
    await db.execAsync('PRAGMA journal_mode = WAL; ' + SEARCH_SCHEMA);
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
})().catch((error) => {
  database = undefined;
  throw error;
});

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 20));
const invalidate = () => useSearchIndex.setState((state) => ({ revision: state.revision + 1 }));

async function removeEntry(db: SQLiteDatabase, id: string) {
  await db.runAsync('DELETE FROM chunks WHERE bookId = ?', id);
  await db.runAsync('DELETE FROM indexed_books WHERE id = ?', id);
}

async function* txtFileBatches(file: ReturnType<typeof localFileOf>) {
  const { src, close } = fileSource(file);
  try {
    yield* txtFileSearchChunks(src);
  } finally {
    close();
  }
}

async function indexBook(db: SQLiteDatabase, book: Book, file: ReturnType<typeof localFileOf>, fingerprint: string) {
  let count = 0;
  let handle: Awaited<ReturnType<typeof openZipFile>> | undefined;
  try {
    let batches: AsyncIterable<SearchChunk[]> | Iterable<SearchChunk[]> = [];
    if (book.format === 'txt') {
      // lido aos pedaços: um TXT de centenas de MB não precisa caber inteiro na memória para entrar na busca
      batches = txtFileBatches(file);
    } else if (book.format === 'pdf' && file.size > 0) {
      batches = pdfSearchChunks(extractPdfPages(file));
    } else if (book.format === 'epub') {
      handle = await openZipFile(file);
      batches = epubSearchChunks(handle.zip);
    }
    await db.withExclusiveTransactionAsync(async (tx) => {
      await removeEntry(tx, book.id);
      const insert = await tx.prepareAsync('INSERT INTO chunks (bookId, chapter, label, page, start, text) VALUES (?, ?, ?, ?, ?, ?)');
      try {
        for await (const chunks of batches) {
          for (const chunk of chunks) {
            await insert.executeAsync(book.id, chunk.chapter, chunk.label, chunk.page, chunk.start, chunk.text);
            count++;
          }
          await yieldToUi();
        }
      } finally {
        await insert.finalizeAsync();
      }
      await tx.runAsync('INSERT INTO indexed_books (id, fingerprint, issue) VALUES (?, ?, ?)', book.id, fingerprint, count ? 0 : 1);
    });
  } finally {
    handle?.close();
  }
  return count > 0;
}

let pending = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let indexing = false;
let retrySkipped = false;
let rebuild = false;
export function scheduleSearchIndex(retry: boolean | 'all' = false) {
  retrySkipped ||= !!retry;
  rebuild ||= retry === 'all';
  pending = true;
  useSearchIndex.setState({ stale: true });
  if (timer || indexing) return;
  timer = setTimeout(() => {
    timer = undefined;
    if (AppState.currentState === 'active') void refreshIndex();
  }, 350);
}

async function refreshIndex() {
  if (indexing || !pending) return;
  indexing = true;
  pending = false;
  const retry = retrySkipped;
  const reindex = rebuild;
  retrySkipped = false;
  rebuild = false;
  useSearchIndex.setState({ running: true, error: false, paused: false });
  let done = 0;
  let skipped = 0;
  try {
    const books = booksSnapshot().filter((book) => supportsLibrarySearch(book.format));
    const busy = useRemoteFiles.getState().busy;
    const downloading = new Set<string>();
    const available = new Map<string, { book: Book; file: ReturnType<typeof localFileOf>; fingerprint: string }>();
    for (const [index, book] of books.entries()) {
      if (index > 0 && index % 12 === 0) await yieldToUi();
      if (busy[book.id] !== undefined || (book.libraryId && busy[`lib:${book.libraryId}`] !== undefined)) {
        downloading.add(book.id);
        continue;
      }
      const file = localFileOf(book);
      if (file.exists) {
        const prefix = book.format === 'epub' ? '1' : `${book.format}:1`;
        available.set(book.id, { book, file, fingerprint: `${prefix}:${file.size}:${file.modificationTime}` });
      }
    }
    useSearchIndex.setState({ done: 0, total: available.size, skipped: 0 });
    const db = await getDatabase();
    const entries = await db.getAllAsync<{ id: string; fingerprint: string; issue: number }>('SELECT id, fingerprint, issue FROM indexed_books');
    const indexed = new Map(entries.map((entry) => [entry.id, entry]));
    const removed = entries.filter(({ id }) => !available.has(id) && !downloading.has(id));
    if (removed.length) {
      await db.withExclusiveTransactionAsync(async (tx) => {
        for (const { id } of removed) await removeEntry(tx, id);
      });
      invalidate();
    }
    for (const { book, file, fingerprint } of available.values()) {
      if (AppState.currentState !== 'active') {
        pending = true;
        retrySkipped ||= retry;
        rebuild ||= reindex;
        return;
      }
      const previous = indexed.get(book.id);
      const needsWork = reindex || previous?.fingerprint !== fingerprint || (retry && previous.issue);
      if (needsWork && !(await batteryAllowsIndexing())) {
        pending = true;
        retrySkipped ||= retry;
        rebuild ||= reindex;
        useSearchIndex.setState({ paused: true });
        return;
      }
      if (reindex || previous?.fingerprint !== fingerprint || (retry && previous.issue)) {
        if (previous) {
          await db.withExclusiveTransactionAsync((tx) => removeEntry(tx, book.id));
          invalidate();
        }
        try {
          if (!await indexBook(db, book, file, fingerprint)) skipped++;
        } catch (error) {
          console.warn('Não foi possível indexar um livro', book.id, error);
          await db.runAsync('INSERT INTO indexed_books (id, fingerprint, issue) VALUES (?, ?, 1)', book.id, fingerprint);
          skipped++;
        }
        invalidate();
        await yieldToUi();
      } else if (previous.issue) skipped++;
      useSearchIndex.setState({ done: ++done, skipped });
    }
    const checkedAt = Date.now();
    await docStore.setMeta('search:indexedAt', String(checkedAt));
    useSearchIndex.setState({ checkedAt, stale: pending });
    if (retry) invalidate();
  } catch (error) {
    console.warn('Não foi possível atualizar o índice de busca', error);
    useSearchIndex.setState({ error: true });
  } finally {
    indexing = false;
    useSearchIndex.setState({ running: false });
    if (pending && AppState.currentState === 'active') scheduleSearchIndex();
  }
}

export function startSearchIndex() {
  const libraryKey = () => JSON.stringify(booksSnapshot()
    .filter((book) => supportsLibrarySearch(book.format)).map(({ id, format, uri, size }) => [id, format, uri, size]));
  let last = libraryKey();
  const docs = docStore.subscribe(COLL.books, () => {
    const next = libraryKey();
    if (next === last) return;
    last = next;
    scheduleSearchIndex();
  });
  const local = events.on('book:file-changed', () => scheduleSearchIndex());
  const files = useRemoteFiles.subscribe((state, previous) => {
    if (Object.keys(previous.busy).some((key) => state.busy[key] === undefined)) scheduleSearchIndex();
  });
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') scheduleSearchIndex();
  });
  // pausou por bateria: volta sozinho ao ligar na tomada ou sair da economia de energia
  const power = Battery.addBatteryStateListener(() => { if (useSearchIndex.getState().paused) scheduleSearchIndex(); });
  const saver = Battery.addLowPowerModeListener(() => { if (useSearchIndex.getState().paused) scheduleSearchIndex(); });
  scheduleSearchIndex();
  return () => { docs(); local(); files(); app.remove(); power.remove(); saver.remove(); };
}

export async function findLibraryText(query: string): Promise<SearchHit[]> {
  const expression = matchExpression(query);
  return expression ? (await getDatabase()).getAllAsync<SearchHit>(SEARCH_RESULTS, expression) : [];
}
