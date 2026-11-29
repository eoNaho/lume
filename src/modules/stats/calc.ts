import { dayDiff, daysAgo } from '@/core/date';
import type { Book, ReadingSession } from '@/domain/types';

export function minutesByDay(sessions: readonly ReadingSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) m.set(s.day, (m.get(s.day) ?? 0) + s.minutes);
  return m;
}

/** Dias seguidos lendo, contando de hoje para trás (ontem ainda conta se hoje ainda não leu). */
export function currentStreak(byDay: Map<string, number>): number {
  let offset = byDay.has(daysAgo(0)) ? 0 : 1;
  let n = 0;
  while (byDay.has(daysAgo(offset))) {
    n++;
    offset++;
  }
  return n;
}

export function longestStreak(byDay: Map<string, number>): number {
  const days = Array.from(byDay.keys()).sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && dayDiff(days[i], days[i - 1]) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

/** Últimos 7 dias, do mais antigo para hoje. */
export function lastWeek(byDay: Map<string, number>) {
  return Array.from({ length: 7 }, (_, i) => {
    const day = daysAgo(6 - i);
    return { day, minutes: byDay.get(day) ?? 0, today: i === 6 };
  });
}

export function finishedThisYear(books: readonly Book[]): number {
  const y = new Date().getFullYear();
  return books.filter((b) => b.finishedAt && new Date(b.finishedAt).getFullYear() === y).length;
}

export function genreShares(books: readonly Book[]) {
  const map = new Map<string, number>();
  for (const b of books) map.set(b.genre, (map.get(b.genre) ?? 0) + 1);
  const total = books.length || 1;
  return Array.from(map.entries())
    .map(([genre, count]) => ({ genre, count, pct: Math.round((count / total) * 100), share: count / total }))
    .sort((a, b) => b.count - a.count);
}
