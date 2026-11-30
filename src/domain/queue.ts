import { statusOf, type Book } from './types';

/**
 * Fila "quero ler": livros marcados que ainda não foram começados, do mais antigo para o mais novo na fila.
 * Quem começa a ler (ou termina) sai da fila sozinho, sem ninguém precisar desmarcar.
 */
export function wantToRead(books: readonly Book[]): Book[] {
  return books
    .filter((b) => b.queuedAt !== undefined && statusOf(b) === 'unread')
    .sort((a, b) => (a.queuedAt ?? 0) - (b.queuedAt ?? 0));
}

/** Sorteia o próximo da fila. `rand` devolve [0, 1) e existe para os testes. */
export function pickNext(queue: readonly Book[], rand: () => number = Math.random): Book | undefined {
  if (!queue.length) return undefined;
  return queue[Math.min(queue.length - 1, Math.floor(rand() * queue.length))];
}
