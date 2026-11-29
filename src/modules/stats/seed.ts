import { daysAgo } from '@/core/date';
import { docStore } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import type { ReadingSession } from '@/domain/types';

/**
 * Sessões de exemplo: uma sequência de 4 dias terminando hoje, uma semana variada
 * e uma corrente antiga de 21 dias, para as estatísticas terem o que mostrar.
 */
export async function seedSessions() {
  const recent: [offset: number, minutes: number, book: string][] = [
    [0, 18, 'b1'], [1, 64, 'b1'], [2, 50, 'b3'], [3, 25, 'b10'],
    [5, 45, 'b1'], [6, 32, 'b3'],
  ];
  const old: [number, number, string][] = Array.from({ length: 21 }, (_, i) => [12 + i, 20 + ((i * 7) % 25), 'b9']);
  for (const [offset, minutes, bookId] of [...recent, ...old]) {
    const day = daysAgo(offset);
    const s: ReadingSession = { id: `${day}-${bookId}`, bookId, day, minutes, pages: Math.round(minutes * 0.7) };
    await docStore.put(COLL.sessions, s, { seed: true });
  }
}
