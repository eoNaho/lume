import { bookQueryPredicate, plain } from './bookQuery';
import { statusOf, type Book, type ShelfFilter } from './types';

export { bookQueryPredicate } from './bookQuery';

/** Texto livre e campos (`autor:machado`, veja `bookQuery.ts`). Para filtrar muitos livros, use `bookQueryPredicate`. */
export function matchesBookQuery(book: Book, query: string): boolean {
  return bookQueryPredicate(query)(book);
}

export const SMART_SHELVES_COLLECTION = 'shelves';

/** Mantém apenas filtros válidos quando a prateleira volta de um backup ou da sincronização. */
export function normalizeShelfFilter(filter: ShelfFilter | undefined): ShelfFilter {
  const clean: ShelfFilter = {};
  const text = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 100) : '';
  const genre = text(filter?.genre);
  const tag = text(filter?.tag);
  const series = text(filter?.series);
  if (genre) clean.genre = genre;
  if (tag) clean.tag = tag;
  if (series) clean.series = series;
  const status = filter?.status;
  if (status === 'unread' || status === 'reading' || status === 'finished') clean.status = status;
  const format = filter?.format;
  if (format === 'epub' || format === 'pdf' || format === 'cbz' || format === 'txt') clean.format = format;
  const rating = filter?.minRating;
  if (typeof rating === 'number' && Number.isFinite(rating) && rating >= 1 && rating <= 5) clean.minRating = rating;
  return clean;
}

export function shelfPredicate(filter: ShelfFilter | undefined): (book: Book) => boolean {
  const { genre, tag, status, minRating, format, series } = normalizeShelfFilter(filter);
  const normGenre = genre && plain(genre);
  const normTag = tag && plain(tag);
  const normSeries = series && plain(series);
  return (book) => (!normGenre || plain(book.genre) === normGenre)
    && (!normTag || (book.tags ?? []).some((value) => plain(value) === normTag))
    && (!status || statusOf(book) === status)
    && (minRating === undefined || book.rating >= minRating)
    && (!format || book.format === format)
    && (!normSeries || plain(book.series ?? '') === normSeries);
}
