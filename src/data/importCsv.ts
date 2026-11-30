import { uid } from '@/core/date';
import type { Book } from '@/domain/types';
import { normalizeIsbn } from './books/isbn';
import { htmlToText } from './books/search';

/**
 * Importa metadados e histórico de leitura a partir de um CSV, sem vincular arquivos de leitura.
 */

/** CSV simples: vírgula, aspas duplas com "" escapado, quebras de linha dentro de aspas, BOM e CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const columnKey = (s: string) => fold(s).replace(/[_-]/g, ' ').replace(/\s+/g, ' ');

const ALIASES = {
  title: ['title', 'titulo'],
  author: ['author', 'autor'],
  pages: ['number of pages', 'pages', 'paginas', 'numero de paginas'],
  rating: ['my rating', 'rating', 'nota', 'avaliacao'],
  shelf: ['exclusive shelf', 'shelf', 'status', 'estante'],
  dateRead: ['date read', 'data de leitura', 'lido em'],
  dateAdded: ['date added', 'data de adicao', 'adicionado em'],
  genre: ['genre', 'genero', 'bookshelves'],
  isbn: ['isbn13', 'isbn 13', 'isbn', 'isbn/uid'],
  review: ['my review', 'review'],
  description: ['description'],
  tags: ['tags'],
  series: ['series', 'serie'],
  seriesIndex: ['series index', 'series number'],
  format: ['formats', 'format'],
};

export const CSV_SOURCES = {
  goodreads: 'Goodreads',
  calibre: 'Calibre',
  storygraph: 'StoryGraph',
  hardcover: 'Hardcover',
} as const;

export type CsvSource = keyof typeof CSV_SOURCES;
type CsvField = keyof typeof ALIASES;
type CsvBook = Pick<Book, 'title' | 'author' | 'isbn'>;

const SOURCE_COLUMNS: Record<CsvSource, Partial<Record<CsvField, string[]>>> = {
  goodreads: {},
  calibre: { author: ['authors'], dateAdded: ['timestamp'], description: ['comments'] },
  storygraph: { author: ['authors'], shelf: ['read status'], rating: ['star rating'], dateRead: ['last date read'] },
  hardcover: { author: ['authors'], shelf: ['reading status'], dateRead: ['read date', 'finished'], pages: ['page count'] },
};

// cores de capa dos livros criados pela importação (dados de exemplo, não tema)
const PALETTE: [string, string][] = [
  ['#1E2633', '#C8372D'],
  ['#2A1416', '#E0A458'],
  ['#E9E2D6', '#0E0E0F'],
  ['#16202E', '#9DB3CF'],
  ['#3A0F14', '#E9E2D6'],
  ['#232326', '#E9E2D6'],
];
const SHAPES = ['arch', 'dot', 'band'] as const;

const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

const parseDate = (s: string | undefined): number | undefined => {
  const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec((s ?? '').trim());
  if (!m) return undefined;
  const [year, month, day] = m.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date.getTime() : undefined;
};

function bookFormat(formats: string): Book['format'] {
  const available = formats.toLowerCase().split(/[,;\s]+/);
  return (['epub', 'pdf', 'cbz', 'txt'] as const).find((format) => available.includes(format)) ?? 'epub';
}

export interface CsvImport {
  books: Book[];
  /** Linhas sem título ou de livros que já estavam na estante. */
  skipped: number;
}

export function importLibraryCsv(source: CsvSource, text: string, existing: readonly CsvBook[], now = Date.now()): CsvImport {
  return rowsToBooks(parseCsv(text), existing, now, source);
}

/** Deduplica pelo ISBN ou pelo par título e autor quando falta o ISBN em um dos livros. */
export function rowsToBooks(rows: string[][], existing: readonly CsvBook[], now = Date.now(), source: CsvSource = 'goodreads'): CsvImport {
  if (rows.length < 2) throw new Error('A planilha está vazia.');
  const header = rows[0].map(columnKey);
  const columns = (field: CsvField) => [...(SOURCE_COLUMNS[source][field] ?? []), ...ALIASES[field]]
    .map((name) => header.indexOf(name)).filter((index) => index >= 0);
  const idx = Object.fromEntries((Object.keys(ALIASES) as CsvField[]).map((field) => [field, columns(field)])) as Record<CsvField, number[]>;
  if (!idx.title.length) throw new Error('Não achei a coluna de título. Use "Title" ou "Título".');

  const nameKey = (book: CsvBook) => JSON.stringify([fold(book.title), fold(book.author)]);
  const seenNames = new Set<string>();
  const namesWithoutIsbn = new Set<string>();
  const seenIsbns = new Set<string>();
  const remember = (key: string, isbn: string | null) => {
    seenNames.add(key);
    if (isbn) seenIsbns.add(isbn);
    else namesWithoutIsbn.add(key);
  };
  for (const book of existing) remember(nameKey(book), normalizeIsbn(book.isbn ?? ''));
  const books: Book[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const values = (field: CsvField) => idx[field].map((i) => (r[i] ?? '').trim());
    const get = (field: CsvField) => values(field).find(Boolean) ?? '';
    const title = get('title');
    const author = get('author');
    const isbn = values('isbn').map((value) => normalizeIsbn(value.replace(/^[='"]+|"+$/g, ''))).find(Boolean) ?? null;
    const key = nameKey({ title, author });
    const duplicate = isbn ? seenIsbns.has(isbn) || namesWithoutIsbn.has(key) : seenNames.has(key);
    if (!title || duplicate) {
      skipped++;
      continue;
    }
    remember(key, isbn);

    const pages = Math.max(0, parseInt(get('pages').replace(/\D/g, ''), 10) || 0);
    const shelf = columnKey(get('shelf'));
    const finished = /^(read|finished|lido|lidos)$/.test(shelf) || (source === 'hardcover' && shelf === '3');
    const reading = /^(currently reading|reading|lendo|paused)$/.test(shelf) || (source === 'hardcover' && shelf === '2');
    const queued = /^(to read|want to read)$/.test(shelf) || (source === 'hardcover' && shelf === '1');
    const added = parseDate(get('dateAdded')) ?? now;
    const finishedAt = finished ? (parseDate(get('dateRead')) ?? added) : undefined;
    const genreRaw = get('genre').split(',').map((g) => g.trim()).find((g) => g && !/^(read|to-read|currently-reading)$/i.test(g));
    const tags = [...new Set(get('tags').split(',').map((tag) => tag.trim()).filter(Boolean))];
    const series = get('series');
    const seriesIndex = parseFloat(get('seriesIndex').replace(',', '.'));
    const description = get('description');
    const [bg, fg] = PALETTE[hash(`${fold(title)}|${fold(author)}`) % PALETTE.length];

    books.push({
      id: uid('bk'),
      title,
      author,
      isbn: isbn ?? undefined,
      genre: genreRaw || 'Importados',
      pages,
      read: finished ? pages : reading ? Math.max(1, Math.round(pages * 0.01)) : 0,
      rating: Math.max(0, Math.min(5, Number(get('rating').replace(',', '.')) || 0)),
      description: source === 'calibre' ? htmlToText(description).trim() : description,
      review: get('review') || undefined,
      series: series || undefined,
      seriesIndex: series && Number.isFinite(seriesIndex) ? seriesIndex : undefined,
      tags: tags.length ? tags : undefined,
      cover: { bg, fg, shape: SHAPES[hash(title) % SHAPES.length] },
      format: bookFormat(get('format')),
      addedAt: added,
      lastReadAt: finished || reading ? (finishedAt ?? parseDate(get('dateRead')) ?? added) : undefined,
      finishedAt,
      queuedAt: source !== 'goodreads' && queued ? added : undefined,
    });
  }
  return { books, skipped };
}
