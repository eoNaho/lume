import type { Book } from './types';

/**
 * Progresso de leitura em documento próprio (coleção `progress`, id = id do livro).
 *
 * Por quê: virar a página acontece o tempo todo; se cada virada regravasse o `Book` inteiro, a sincronização
 * (vence a gravação mais recente do documento) apagaria uma edição de título ou capa feita em outro aparelho
 * enquanto este lia. Separado, o progresso só disputa com progresso.
 *
 * Compatibilidade: versões antigas do app ainda gravam `read`/`lastReadAt` no próprio livro. Por isso vale o
 * que tiver o `lastReadAt` mais recente, venha do livro ou do documento de progresso.
 */
export interface ReadingProgress {
  /** Id do livro. */
  id: string;
  read: number;
  lastReadAt: number;
}

/** O livro com o progresso mais recente aplicado. Sem progresso mais novo, devolve o mesmo objeto. */
export function withProgress(book: Book, p: ReadingProgress | undefined): Book {
  if (!p || (book.lastReadAt ?? 0) >= p.lastReadAt) return book;
  const read = Math.max(0, book.pages > 0 ? Math.min(book.pages, p.read) : p.read);
  if (read === book.read && p.lastReadAt === book.lastReadAt) return book;
  return { ...book, read, lastReadAt: p.lastReadAt };
}

/** Aplica o progresso a cada livro. Livros sem mudança mantêm a mesma referência (bom para memorização). */
export function mergeProgress(books: readonly Book[], progress: readonly ReadingProgress[]): readonly Book[] {
  if (!progress.length) return books;
  const byId = new Map(progress.map((p) => [p.id, p]));
  let changed = false;
  const out = books.map((b) => {
    const m = withProgress(b, byId.get(b.id));
    if (m !== b) changed = true;
    return m;
  });
  return changed ? out : books;
}

/** Quando a leitura chega ao fim, a data de término; voltar antes do fim a desfaz. Puro, para testar. */
export function finishedAtFor(book: Pick<Book, 'pages' | 'finishedAt'>, read: number, now: number): number | undefined {
  return book.pages > 0 && read >= book.pages ? (book.finishedAt ?? now) : undefined;
}
