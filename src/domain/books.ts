import { useMemo } from 'react';
import { docStore } from '@/data/docStore';
import { useDocs } from '@/data/hooks';
import { COLL } from './actions';
import { mergeProgress, withProgress, type ReadingProgress } from './progress';
import type { Book } from './types';

/**
 * Leitura dos livros JÁ com o progresso aplicado (veja `progress.ts`). Toda tela que mostra página lida,
 * status ou "lido por último" deve ler por aqui, não direto de `useDocs<Book>(COLL.books)`.
 */

let memo: { books: readonly Book[]; progress: readonly ReadingProgress[]; out: readonly Book[] } | null = null;

/** Lista estável: a mesma referência enquanto livros e progresso não mudarem. */
export function booksSnapshot(): readonly Book[] {
  const books = docStore.snapshot<Book>(COLL.books);
  const progress = docStore.snapshot<ReadingProgress>(COLL.progress);
  if (memo && memo.books === books && memo.progress === progress) return memo.out;
  memo = { books, progress, out: mergeProgress(books, progress) };
  return memo.out;
}

export function bookById(id: string): Book | undefined {
  const book = docStore.get<Book>(COLL.books, id);
  return book && withProgress(book, docStore.get<ReadingProgress>(COLL.progress, id));
}

export function useBooks(): readonly Book[] {
  const books = useDocs<Book>(COLL.books);
  const progress = useDocs<ReadingProgress>(COLL.progress);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => booksSnapshot(), [books, progress]);
}

export function useBook(id: string | undefined): Book | undefined {
  const books = useBooks();
  return useMemo(() => (id ? books.find((b) => b.id === id) : undefined), [books, id]);
}
