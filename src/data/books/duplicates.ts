import type { Book } from '@/domain/types';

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
