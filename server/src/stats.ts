import type { DB } from './db.js';
import { addDays, dayDiff } from './types.js';

export interface UserStats {
  totalMinutes: number;
  totalPages: number;
  todayMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
  yearMinutes: number;
  streak: number;
  longestStreak: number;
  activeDays: number;
  booksFinished: number;
  booksFinishedThisYear: number;
  goals: { dailyMinutes: number; yearBooks: number };
  /** Últimos 30 dias, do mais antigo ao mais novo. */
  last30: { day: string; minutes: number }[];
}

export function userGoals(db: DB, userId: string): { dailyMinutes: number; yearBooks: number } {
  const rows = db.prepare("SELECT data FROM docs WHERE user_id = ? AND collection = 'settings' AND deleted = 0").all(userId) as { data: string }[];
  let dailyMinutes = 0;
  let yearBooks = 0;
  for (const r of rows) {
    try {
      const d = JSON.parse(r.data);
      if (typeof d.dailyGoalMin === 'number') dailyMinutes = d.dailyGoalMin;
      if (typeof d.yearGoalBooks === 'number') yearBooks = d.yearGoalBooks;
    } catch {
      /* doc inválido: ignora */
    }
  }
  return { dailyMinutes, yearBooks };
}

/** `today` é o dia local do cliente (YYYY-MM-DD); o servidor não adivinha fuso. */
export function computeStats(db: DB, userId: string, today: string): UserStats {
  const days = db
    .prepare('SELECT day, SUM(minutes) AS minutes, SUM(pages) AS pages FROM reading_days WHERE user_id = ? GROUP BY day ORDER BY day')
    .all(userId) as { day: string; minutes: number; pages: number }[];

  const byDay = new Map(days.map((d) => [d.day, d.minutes]));
  const sumSince = (from: string) => days.filter((d) => d.day >= from && d.day <= today).reduce((a, d) => a + d.minutes, 0);

  const active = days.filter((d) => d.minutes > 0).map((d) => d.day);
  const activeSet = new Set(active);

  // sequência atual: conta a partir de hoje, ou de ontem se hoje ainda não leu (a sequência não "quebra" até o dia acabar)
  let streak = 0;
  let cursor = activeSet.has(today) ? today : addDays(today, -1);
  while (activeSet.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }

  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of active) {
    run = prev && dayDiff(d, prev) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }

  const year = today.slice(0, 4);
  const finished = db
    .prepare("SELECT data FROM docs WHERE user_id = ? AND collection = 'books' AND deleted = 0")
    .all(userId) as { data: string }[];
  let booksFinished = 0;
  let booksFinishedThisYear = 0;
  for (const r of finished) {
    try {
      const b = JSON.parse(r.data);
      if (typeof b.finishedAt === 'number') {
        booksFinished++;
        // finishedAt é epoch ms; o ano vem do dia local aproximado por UTC (suficiente para meta anual)
        if (new Date(b.finishedAt).getUTCFullYear() === Number(year)) booksFinishedThisYear++;
      }
    } catch {
      /* ignora */
    }
  }

  return {
    totalMinutes: days.reduce((a, d) => a + d.minutes, 0),
    totalPages: days.reduce((a, d) => a + d.pages, 0),
    todayMinutes: byDay.get(today) ?? 0,
    weekMinutes: sumSince(addDays(today, -6)),
    monthMinutes: sumSince(`${today.slice(0, 7)}-01`),
    yearMinutes: sumSince(`${year}-01-01`),
    streak,
    longestStreak: longest,
    activeDays: active.length,
    booksFinished,
    booksFinishedThisYear,
    goals: userGoals(db, userId),
    last30: Array.from({ length: 30 }, (_, i) => {
      const day = addDays(today, i - 29);
      return { day, minutes: byDay.get(day) ?? 0 };
    }),
  };
}

export type Period = 'week' | 'month' | 'year' | 'all';

export function periodStart(period: Period, today: string): string {
  switch (period) {
    case 'week':
      return addDays(today, -6);
    case 'month':
      return `${today.slice(0, 7)}-01`;
    case 'year':
      return `${today.slice(0, 4)}-01-01`;
    default:
      return '0000-01-01';
  }
}
