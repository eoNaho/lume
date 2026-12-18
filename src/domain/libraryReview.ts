import { normalizeIsbn } from '@/data/books/isbn';
import type { Book } from './types';

type ReviewBook = Pick<Book, 'id' | 'title' | 'author' | 'isbn' | 'uri' | 'size'>;
export type DuplicateReason = 'isbn' | 'title' | 'file';
export interface DuplicatePair<T> { first: T; second: T; reason: DuplicateReason }

const key = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Sugestões para revisão: ISBNs diferentes nunca são tratados como a mesma edição. */
export function findReviewDuplicates<T extends ReviewBook>(books: readonly T[]): DuplicatePair<T>[] {
  const pairs: DuplicatePair<T>[] = [];
  const buckets = new Map<string, number[]>();
  const editions = books.map(book => normalizeIsbn(book.isbn ?? ''));
  books.forEach((second, index) => {
    const isbn = editions[index];
    const file = second.uri?.trim().toLowerCase();
    const title = key(second.title);
    const author = key(second.author);
    const seen = new Set<number>();
    const match = (reason: DuplicateReason, value: string) => {
      const bucket = reason + ':' + value;
      const previous = buckets.get(bucket) ?? [];
      for (const i of previous) {
        if (seen.has(i) || (isbn && editions[i] && isbn !== editions[i])) continue;
        const first = books[i];
        if (reason === 'file' && first.size !== undefined && second.size !== undefined && first.size !== second.size) continue;
        seen.add(i);
        pairs.push({ first, second, reason });
      }
      previous.push(index);
      buckets.set(bucket, previous);
    };
    if (isbn) match('isbn', isbn);
    if (file) match('file', file);
    if (title && author) match('title', title + '|' + author);
  });
  return pairs;
}
