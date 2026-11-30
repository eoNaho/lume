import type { Book } from '@/domain/types';
import { normalizeIsbn } from './isbn';

/**
 * Já existe um livro vindo deste arquivo? Compara o nome original (sem diferenciar maiúscula) e,
 * quando os dois lados sabem o tamanho, o tamanho também. Assim "livro.epub" de pastas diferentes
 * só conta como repetido se for do mesmo tamanho.
 */
export function findDuplicate<T extends Pick<Book, 'uri' | 'size'>>(existing: readonly T[], name: string, size?: number): T | undefined {
  const n = name.trim().toLowerCase();
  return existing.find((b) => {
    if (!b.uri || b.uri.trim().toLowerCase() !== n) return false;
    return b.size === undefined || size === undefined || b.size === size;
  });
}

const normalizedName = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Só usa título e autoria para registros antigos que ainda não têm ISBN. */
export function findIsbnDuplicate<T extends Pick<Book, 'isbn' | 'title' | 'author'>>(
  books: readonly T[], candidate: { isbn: string; title?: string; author?: string },
): T | undefined {
  const isbn = normalizeIsbn(candidate.isbn);
  if (!isbn) return undefined;
  const sameEdition = books.find((book) => book.isbn && normalizeIsbn(book.isbn) === isbn);
  if (sameEdition || !candidate.title || !candidate.author) return sameEdition;
  const title = normalizedName(candidate.title);
  const author = normalizedName(candidate.author);
  return books.find((book) => !book.isbn && normalizedName(book.title) === title && normalizedName(book.author) === author);
}
