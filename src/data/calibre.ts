import type { Book } from '@/domain/types';
import { normalizeIsbn } from './books/isbn';

/**
 * Pasta do Calibre: cada livro é uma pasta com `metadata.opf`, `cover.jpg` e os arquivos (EPUB, PDF…).
 * Não precisa do metadata.db.
 */

export interface CalibreFolderBook {
  title: string;
  author: string;
  isbn?: string;
  series?: string;
  seriesIndex?: number;
  description?: string;
  language?: string;
  /** Caminhos relativos à pasta do livro. */
  files: string[];
  cover?: string;
  folder: string;
}

const tag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  return m ? decode(m[1]) : '';
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();

const metaContent = (xml: string, name: string) => {
  const m = new RegExp(`<meta\\b[^>]*name="${name}"[^>]*content="([^"]*)"`, 'i').exec(xml)
    ?? new RegExp(`<meta\\b[^>]*content="([^"]*)"[^>]*name="${name}"`, 'i').exec(xml);
  return m ? decode(m[1]) : '';
};

const READABLE = /\.(epub|pdf|cbz|cbr|cbt|cb7|txt|m4b|m4a|mp3)$/i;

/** Lê um `metadata.opf` do Calibre (o XML que fica em cada pasta do livro). */
export function parseCalibreOpf(xml: string, files: string[], folder = ''): CalibreFolderBook | null {
  const title = tag(xml, 'dc:title') || tag(xml, 'title');
  if (!title) return null;
  const author = tag(xml, 'dc:creator') || tag(xml, 'creator');
  const isbn = [...xml.matchAll(/<dc:identifier\b[^>]*>([\s\S]*?)<\/dc:identifier>/gi)]
    .map((m) => decode(m[1]))
    .map((v) => normalizeIsbn(v))
    .find((v): v is string => !!v);
  const series = metaContent(xml, 'calibre:series');
  const seriesIndex = Number(metaContent(xml, 'calibre:series_index'));
  const readable = files.filter((f) => READABLE.test(f));
  const cover = files.find((f) => /^cover\.(jpe?g|png|webp)$/i.test(f.split('/').pop() ?? ''));
  return {
    title,
    author,
    folder,
    files: readable,
    ...(isbn ? { isbn } : {}),
    ...(series ? { series, ...(Number.isFinite(seriesIndex) ? { seriesIndex } : {}) } : {}),
    ...(tag(xml, 'dc:description') ? { description: tag(xml, 'dc:description').slice(0, 4000) } : {}),
    ...(tag(xml, 'dc:language') ? { language: tag(xml, 'dc:language') } : {}),
    ...(cover ? { cover } : {}),
  };
}

export function calibreBookPatch(info: CalibreFolderBook): Partial<Book> {
  return {
    title: info.title,
    author: info.author,
    ...(info.isbn ? { isbn: info.isbn } : {}),
    ...(info.series ? { series: info.series, ...(info.seriesIndex !== undefined ? { seriesIndex: info.seriesIndex } : {}) } : {}),
    ...(info.description ? { description: info.description } : {}),
    ...(info.language ? { language: info.language } : {}),
  };
}
