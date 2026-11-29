import { uid } from '@/core/date';
import type { Book } from '@/domain/types';

/**
 * Importação de planilha (exportação do Goodreads ou um CSV seu). Cria livros "de catálogo": sem arquivo
 * ainda, só título, autor, páginas, nota e o quanto já foi lido.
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

const ALIASES: Record<string, string[]> = {
  title: ['title', 'titulo'],
  author: ['author', 'autor'],
  pages: ['number of pages', 'pages', 'paginas', 'numero de paginas'],
  rating: ['my rating', 'rating', 'nota', 'avaliacao'],
  shelf: ['exclusive shelf', 'shelf', 'status', 'estante'],
  dateRead: ['date read', 'data de leitura', 'lido em'],
  dateAdded: ['date added', 'data de adicao', 'adicionado em'],
  genre: ['genre', 'genero', 'bookshelves'],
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
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  return Number.isFinite(t) ? t : undefined;
};

export interface CsvImport {
  books: Book[];
  /** Linhas sem título ou de livros que já estavam na estante. */
  skipped: number;
}

/** Converte as linhas (a primeira é o cabeçalho) em livros novos, pulando repetidos por título + autor. */
export function rowsToBooks(rows: string[][], existing: readonly Pick<Book, 'title' | 'author'>[], now = Date.now()): CsvImport {
  if (rows.length < 2) throw new Error('A planilha está vazia.');
  const header = rows[0].map(fold);
  const idx = Object.fromEntries(Object.entries(ALIASES).map(([k, names]) => [k, header.findIndex((h) => names.includes(h))])) as Record<string, number>;
  if (idx.title < 0) throw new Error('Não achei a coluna de título. Use "Title" (Goodreads) ou "Título".');

  const seen = new Set(existing.map((b) => `${fold(b.title)}|${fold(b.author)}`));
  const books: Book[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const get = (k: string) => (idx[k] >= 0 ? (r[idx[k]] ?? '').trim() : '');
    const title = get('title');
    const author = get('author');
    const key = `${fold(title)}|${fold(author)}`;
    if (!title || seen.has(key)) {
      skipped++;
      continue;
    }
    seen.add(key);

    const pages = Math.max(0, parseInt(get('pages').replace(/\D/g, ''), 10) || 0);
    const shelf = fold(get('shelf'));
    const finished = /^(read|lido|lidos)$/.test(shelf);
    const reading = /(currently|lendo)/.test(shelf);
    const added = parseDate(get('dateAdded')) ?? now;
    const finishedAt = finished ? (parseDate(get('dateRead')) ?? added) : undefined;
    const genreRaw = get('genre').split(',').map((g) => g.trim()).find((g) => g && !/^(read|to-read|currently-reading)$/i.test(g));
    const [bg, fg] = PALETTE[hash(key) % PALETTE.length];

    books.push({
      id: uid('bk'),
      title,
      author,
      genre: genreRaw || 'Importados',
      pages,
      read: finished ? pages : reading ? Math.max(1, Math.round(pages * 0.01)) : 0,
      rating: Math.max(0, Math.min(5, Number(get('rating').replace(',', '.')) || 0)),
      description: '',
      cover: { bg, fg, shape: SHAPES[hash(title) % SHAPES.length] },
      // sem arquivo: o leitor avisa "arquivo ausente" até a pessoa importar o livro de verdade
      format: 'epub',
      addedAt: added,
      lastReadAt: finished || reading ? (finishedAt ?? added) : undefined,
      finishedAt,
    });
  }
  return { books, skipped };
}
