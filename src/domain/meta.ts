import type { Book } from './types';

export interface MetaPatch {
  pages?: number;
  genre?: string;
  thumb?: string;
}

/** Gêneros que o app põe sozinho quando não sabe: aceitam ser substituídos por um dado melhor. */
const PLACEHOLDER_GENRES = new Set(['', 'importados']);

/**
 * Completa o livro com dados de fora SÓ onde falta algo: nunca sobrescreve o que a pessoa editou.
 * Devolve o livro novo e os nomes (em português) do que foi preenchido.
 */
export function mergeBookMeta(book: Book, patch: MetaPatch): { book: Book; filled: string[] } {
  const next: Book = { ...book };
  const filled: string[] = [];
  if (patch.pages && patch.pages > 0 && book.pages === 0) {
    next.pages = Math.round(patch.pages);
    filled.push('páginas');
  }
  if (patch.genre && PLACEHOLDER_GENRES.has(book.genre.trim().toLowerCase())) {
    next.genre = patch.genre.trim().slice(0, 40);
    filled.push('gênero');
  }
  if (patch.thumb && !book.thumb) {
    next.thumb = patch.thumb;
    filled.push('capa');
  }
  return { book: next, filled };
}
