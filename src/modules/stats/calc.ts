import { dayDiff, daysAgo } from '@/core/date';
import type { Book, ReadingSession } from '@/domain/types';

export function minutesByDay(sessions: readonly ReadingSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) m.set(s.day, (m.get(s.day) ?? 0) + s.minutes);
  return m;
}

export function pagesByDay(sessions: readonly ReadingSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) m.set(s.day, (m.get(s.day) ?? 0) + s.pages);
  return m;
}

/** Dias seguidos batendo a meta diária, de hoje para trás (hoje ainda sem meta não quebra a sequência). */
export function goalStreak(byDay: Map<string, number>, goalMin: number): number {
  const hit = (day: string) => (byDay.get(day) ?? 0) >= goalMin;
  let offset = hit(daysAgo(0)) ? 0 : 1;
  let n = 0;
  while (hit(daysAgo(offset))) {
    n++;
    offset++;
  }
  return n;
}

export interface WeekTotal {
  /** Primeiro dia da janela de 7 dias (YYYY-MM-DD). */
  start: string;
  minutes: number;
  pages: number;
  current: boolean;
}

/** Últimas `weeks` janelas de 7 dias terminando hoje, da mais antiga para a atual. */
export function weeklyTotals(sessions: readonly ReadingSession[], weeks = 8): WeekTotal[] {
  const out: WeekTotal[] = Array.from({ length: weeks }, (_, i) => ({
    start: daysAgo((weeks - i) * 7 - 1),
    minutes: 0,
    pages: 0,
    current: i === weeks - 1,
  }));
  const today = daysAgo(0);
  for (const s of sessions) {
    const ago = dayDiff(today, s.day);
    if (ago < 0 || ago >= weeks * 7) continue;
    const w = out[weeks - 1 - Math.floor(ago / 7)];
    w.minutes += s.minutes;
    w.pages += s.pages;
  }
  return out;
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

// ---------- conquistas e resumo do ano ----------

export interface Achievement {
  id: string;
  title: string;
  desc: string;
  /** 0 a 1. */
  progress: number;
  done: boolean;
}

const ach = (id: string, title: string, desc: string, value: number, goal: number): Achievement => ({
  id,
  title,
  desc,
  progress: Math.min(1, value / goal),
  done: value >= goal,
});

/** Conquistas calculadas na hora a partir dos livros e das sessões; nada é gravado. */
export function achievements(books: readonly Book[], sessions: readonly ReadingSession[]): Achievement[] {
  const finished = books.filter((b) => b.finishedAt).length;
  const byDay = minutesByDay(sessions);
  const streak = longestStreak(byDay);
  const hours = sessions.reduce((a, s) => a + s.minutes, 0) / 60;
  const pages = books.reduce((a, b) => a + b.read, 0);
  return [
    ach('first', 'Primeira página virada', 'Termine 1 livro', finished, 1),
    ach('five', 'Leitor frequente', 'Termine 5 livros', finished, 5),
    ach('ten', 'Estante em dia', 'Termine 10 livros', finished, 10),
    ach('streak7', 'Semana inteira', 'Leia 7 dias seguidos', streak, 7),
    ach('streak30', 'Hábito de ferro', 'Leia 30 dias seguidos', streak, 30),
    ach('hours10', 'Dez horas', 'Some 10 horas de leitura', hours, 10),
    ach('hours100', 'Cem horas', 'Some 100 horas de leitura', hours, 100),
    ach('pages1000', 'Mil páginas', 'Leia 1.000 páginas', pages, 1000),
  ];
}

export interface YearSummary {
  year: number;
  booksFinished: number;
  minutes: number;
  pages: number;
  /** Dias com pelo menos uma sessão. */
  days: number;
  topGenre: string | null;
  /** Mês (0-11) com mais minutos, ou null se não houve leitura. */
  bestMonth: number | null;
  bestDay: { day: string; minutes: number } | null;
}

export function yearSummary(books: readonly Book[], sessions: readonly ReadingSession[], year: number): YearSummary {
  const prefix = `${year}-`;
  const mine = sessions.filter((s) => s.day.startsWith(prefix));
  const byDay = minutesByDay(mine);
  const months = new Array<number>(12).fill(0);
  for (const s of mine) months[Number(s.day.slice(5, 7)) - 1] += s.minutes;
  const finished = books.filter((b) => b.finishedAt && new Date(b.finishedAt).getFullYear() === year);
  let bestDay: YearSummary['bestDay'] = null;
  for (const [day, minutes] of byDay) if (!bestDay || minutes > bestDay.minutes) bestDay = { day, minutes };
  const bestMinutes = Math.max(...months);
  return {
    year,
    booksFinished: finished.length,
    minutes: mine.reduce((a, s) => a + s.minutes, 0),
    pages: mine.reduce((a, s) => a + s.pages, 0),
    days: byDay.size,
    topGenre: genreShares(finished)[0]?.genre ?? null,
    bestMonth: bestMinutes > 0 ? months.indexOf(bestMinutes) : null,
    bestDay,
  };
}

export const MONTHS_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Variação em % de `now` sobre `before`; nulo quando não há base para comparar. */
export function pctChange(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Uma linha por sessão (dia, livro, minutos, páginas), do dia mais antigo ao mais novo. Abre em planilha. */
export function sessionsToCsv(sessions: readonly ReadingSession[], books: readonly Pick<Book, 'id' | 'title' | 'author'>[]): string {
  const byId = new Map(books.map((b) => [b.id, b]));
  const rows = [...sessions]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((s) => [s.day, byId.get(s.bookId)?.title ?? '', byId.get(s.bookId)?.author ?? '', s.minutes, s.pages].map(csvCell).join(','));
  return ['day,title,author,minutes,pages', ...rows].join('\n') + '\n';
}
