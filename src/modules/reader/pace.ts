import type { ReadingSession } from '@/domain/types';

type Sample = Pick<ReadingSession, 'bookId' | 'minutes' | 'pages'>;

/** A média usa minutos ativos de leitura, com peso proporcional à duração de cada sessão. */
export function readingPace(sessions: readonly Sample[], bookId: string): number | undefined {
  let pages = 0;
  let minutes = 0;
  for (const session of sessions) {
    if (session.bookId !== bookId || !Number.isFinite(session.pages) || session.pages <= 0
      || !Number.isFinite(session.minutes) || session.minutes <= 0) continue;
    pages += session.pages;
    minutes += session.minutes;
  }
  return minutes >= 3 && pages >= 2 ? pages / minutes : undefined;
}
