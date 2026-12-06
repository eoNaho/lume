import { normalizeIsbn } from '@/data/books/isbn';
import type { Book } from './types';

type ReviewBook = Pick<Book, 'id' | 'title' | 'author' | 'isbn' | 'uri' | 'size'>;
export type DuplicateReason = 'isbn' | 'title' | 'file';
export interface DuplicatePair<T> { first: T; second: T; reason: DuplicateReason }

const key = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Sugestões para revisão: ISBNs diferentes nunca são tratados como a mesma edição. */
export function findReviewDuplicates<T extends ReviewBook>(books: readonly T[]): DuplicatePair<T>[] {
  const pairs: DuplicatePair<T>[] = [];
  for (let i = 0; i < books.length; i++) for (let j = i + 1; j < books.length; j++) {
    const first = books[i]; const second = books[j];
    const a = normalizeIsbn(first.isbn ?? ''); const b = normalizeIsbn(second.isbn ?? '');
    if (a && b && a !== b) continue;
    let reason: DuplicateReason | undefined;
    if (a && b && a === b) reason = 'isbn';
    else if (first.uri && second.uri && first.uri.trim().toLowerCase() === second.uri.trim().toLowerCase()
      && (first.size === undefined || second.size === undefined || first.size === second.size)) reason = 'file';
    else if (key(first.title) && key(first.author) && key(first.title) === key(second.title) && key(first.author) === key(second.author)) reason = 'title';
    if (reason) pairs.push({ first, second, reason });
  }
  return pairs;
}
