import { statusOf, type Book, type ReadingSession } from '@/domain/types';

/** Livro mais recente em leitura e total de minutos do dia local. */
export function readingSummary(books: readonly Book[], sessions: readonly ReadingSession[], today: string) {
  const book = books.filter((item) => statusOf(item) === 'reading')
    .sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0))[0];
  const minutes = sessions.filter((session) => session.day === today)
    .reduce((sum, session) => sum + session.minutes, 0);
  return { book, minutes: Math.round(minutes) };
}
