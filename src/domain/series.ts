import type { Book } from './types';

export const seriesKey = (name?: string) =>
  (name ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();

const compareNames = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });
export const volumeOf = (book: Pick<Book, 'seriesIndex'>) =>
  typeof book.seriesIndex === 'number' && Number.isFinite(book.seriesIndex) && book.seriesIndex > 0 ? book.seriesIndex : undefined;

export function parseSeriesVolume(input: string): number | undefined {
  const text = input.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return undefined;
  return volumeOf({ seriesIndex: Number(text.replace(',', '.')) });
}

export interface SeriesGroup<T extends Pick<Book, 'id' | 'title' | 'series' | 'seriesIndex'> = Book> {
  key: string;
  name: string;
  books: T[];
}

export function seriesGroups<T extends Pick<Book, 'id' | 'title' | 'series' | 'seriesIndex'>>(books: readonly T[]): SeriesGroup<T>[] {
  const groups = new Map<string, SeriesGroup<T>>();
  for (const book of books) {
    const key = seriesKey(book.series);
    if (!key) continue;
    let group = groups.get(key);
    if (!group) {
      group = { key, name: book.series!.trim(), books: [] };
      groups.set(key, group);
    }
    group.books.push(book);
  }
  for (const { books } of groups.values()) {
    books.sort((a, b) => (volumeOf(a) ?? Infinity) - (volumeOf(b) ?? Infinity)
      || compareNames(a.title, b.title) || a.id.localeCompare(b.id));
  }
  return [...groups.values()].sort((a, b) => compareNames(a.name, b.name));
}

/** Um número repetido pode ser outra edição do mesmo volume. Pulamos para o primeiro número maior. */
export function seriesPosition(book: Pick<Book, 'id' | 'seriesIndex'>, group: SeriesGroup) {
  if (!group.books.some(({ id }) => id === book.id)) return null;
  const volume = volumeOf(book);
  const volumes = [...new Set(group.books.map(volumeOf).filter((number) => number !== undefined))];
  const sequential = volumes.length === group.books.length && volumes.every((number, index) => number === index + 1);
  const next = volume === undefined ? undefined
    : group.books.find((candidate) => (volumeOf(candidate) ?? 0) > volume);
  return { volume, total: group.books.length, sequential, next };
}
