import type { Book } from '../../domain/types';
import { titleFromFilename } from './names';

/** O que o próprio arquivo do quadrinho sabe (ComicInfo.xml): o subconjunto que vale a pena completar. */
export interface ComicFileMeta {
  title?: string;
  author?: string;
  pages?: number;
  thumb?: string;
  series?: string;
  seriesIndex?: number;
  description?: string;
  genre?: string;
  tags?: string[];
  comic?: Book['comic'];
}

/**
 * Campos a completar quando um CBR/CB7 vira CBZ e passa a ter metadados legíveis.
 * Só preenche o que está vazio (ou ainda é o palpite do nome do arquivo): edição da pessoa nunca é apagada.
 */
export function fillComicMetadata(book: Book, meta: ComicFileMeta): Partial<Book> {
  const patch: Partial<Book> = {};
  const title = meta.title?.trim();
  if (title && (!book.title.trim() || book.title === titleFromFilename(book.uri ?? ''))) patch.title = title;
  if (!book.author.trim() && meta.author?.trim()) patch.author = meta.author.trim();
  if (!book.pages && meta.pages) patch.pages = meta.pages;
  if (!book.thumb && meta.thumb) patch.thumb = meta.thumb;
  if (!book.description.trim() && meta.description?.trim()) patch.description = meta.description.trim().slice(0, 4000);
  if ((!book.tags || book.tags.length === 0) && meta.tags?.length) patch.tags = meta.tags.slice(0, 12);
  if (!book.comic && meta.comic) patch.comic = meta.comic;
  if ((!book.genre.trim() || book.genre === 'Importados') && meta.genre?.trim()) patch.genre = meta.genre.trim().slice(0, 40);

  const series = meta.series?.trim();
  if (series && !book.series) {
    patch.series = series;
    if (meta.seriesIndex !== undefined) patch.seriesIndex = meta.seriesIndex;
  } else if (series && book.series && book.series === series && book.seriesIndex === undefined && meta.seriesIndex !== undefined) {
    patch.seriesIndex = meta.seriesIndex;
  }
  return patch;
}
