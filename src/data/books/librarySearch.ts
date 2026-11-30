import { parseEpub, spineWeights, estimatePages } from './epub';
import { htmlToText } from './search';
import { readToc } from './toc';
import { decodeText, estimateTxtPages, textToHtml } from './txt';
import type { ZipFile } from './zip';
import type { BookFormat } from '../../domain/types';

export const supportsLibrarySearch = (format: BookFormat): format is 'epub' | 'txt' | 'pdf' =>
  format === 'epub' || format === 'txt' || format === 'pdf';

export const MAX_INDEXED_TXT_BYTES = 8 * 1024 * 1024;
export const MAX_INDEXED_PDF_BYTES = 40 * 1024 * 1024;

export interface SearchChunk {
  chapter: number;
  label: string;
  page: number;
  start: number;
  text: string;
}

/** Overlap mantém passagens encontráveis quando cruzam o limite entre duas partes. */
export function* chunkText(text: string, size = 1200, overlap = 160) {
  if (!Number.isInteger(size) || !Number.isInteger(overlap) || size < 1 || overlap < 0 || overlap >= size / 2) {
    throw new RangeError('Tamanho e sobreposição inválidos');
  }
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) {
      const space = text.lastIndexOf(' ', end);
      if (space > start + size / 2) end = space;
    }
    yield { start, text: text.slice(start, end) };
    if (end === text.length) break;
    const nextSpace = text.indexOf(' ', end - overlap);
    start = nextSpace >= 0 && nextSpace < end ? nextSpace + 1 : end - overlap;
  }
}

/** Processa um capítulo por vez, inclusive quando uma entrada está danificada. */
export async function* epubSearchChunks(zip: ZipFile): AsyncGenerator<SearchChunk[]> {
  const pkg = await parseEpub(zip);
  const toc = await readToc(zip, pkg).catch(() => []);
  const labels = new Map(toc.map(({ target, label }) => [target, label]));
  const weights = spineWeights(zip, pkg);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const pages = estimatePages(weights);
  let weightBefore = 0;
  for (const [chapter, item] of pkg.spine.entries()) {
    const entry = zip.find(item.path);
    let text = '';
    if (entry && entry.size <= 4 * 1024 * 1024 && entry.compressedSize <= 4 * 1024 * 1024) {
      try {
        text = htmlToText(await zip.readText(entry)).normalize('NFC');
      } catch (error) {
        console.warn('Não foi possível indexar um capítulo EPUB', chapter, error);
      }
    }
    const label = labels.get(chapter) ?? `Capítulo ${chapter + 1}`;
    yield [...chunkText(text)].map((chunk) => ({
      ...chunk, chapter, label,
      page: Math.floor((weightBefore + weights[chapter] * chunk.start / text.length) / total * pages),
    }));
    weightBefore += weights[chapter];
  }
}

/** Usa a mesma conversão de parágrafos do leitor para que a posição bata com o que aparece na tela. */
export function* txtSearchChunks(bytes: Uint8Array): Generator<SearchChunk[]> {
  const raw = decodeText(bytes);
  const text = htmlToText(textToHtml(raw)).normalize('NFC');
  const pages = estimateTxtPages(raw.length);
  let batch: SearchChunk[] = [];
  for (const chunk of chunkText(text)) {
    const page = Math.floor(chunk.start / text.length * pages);
    batch.push({ ...chunk, chapter: 0, page, label: `Página estimada ${page + 1}` });
    if (batch.length === 32) {
      yield batch;
      batch = [];
    }
  }
  if (batch.length) yield batch;
}

export async function* pdfSearchChunks(pages: AsyncIterable<{ page: number; text: string }>): AsyncGenerator<SearchChunk[]> {
  for await (const { page, text } of pages) {
    yield [...chunkText(text)].map((chunk) => ({ ...chunk, chapter: page, page, label: `Página ${page}` }));
  }
}

export const SEARCH_SCHEMA = `
  CREATE TABLE IF NOT EXISTS indexed_books (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, issue INTEGER NOT NULL DEFAULT 0);
  CREATE VIRTUAL TABLE IF NOT EXISTS chunks USING fts5(
    bookId UNINDEXED, chapter UNINDEXED, label UNINDEXED, page UNINDEXED, start UNINDEXED, text,
    tokenize='unicode61 remove_diacritics 2'
  );
`;

export const SEARCH_RESULTS = `
  SELECT bookId, chapter, label, page, start,
    start + instr(highlight(chunks, 5, char(1), char(2)), char(1)) - 1 AS matchOffset,
    snippet(chunks, 5, char(1), char(2), '…', 22) AS snippet
  FROM chunks WHERE chunks MATCH ? ORDER BY rank LIMIT 120
`;

export function matchExpression(input: string): string | null {
  const tokens = input.normalize('NFC').match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu);
  if (!tokens || tokens.join('').length < 2) return null;
  return `"${tokens.slice(0, 20).join(' ')}"*`;
}

export interface SearchHit extends Omit<SearchChunk, 'text'> {
  bookId: string;
  snippet: string;
  matchOffset: number;
}

export const snippetMark = (snippet: string) => /\x01([^\x02]+)\x02/.exec(snippet)?.[1] ?? '';
