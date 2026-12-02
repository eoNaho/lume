import { dayKey } from '@/core/date';
import { wantToRead } from '@/domain/queue';
import { progressOf, statusOf, type Book, type ReadingSession } from '@/domain/types';
import type { RecommendedBook } from '@/data/discover/types';
import { mix, readableOn } from '@/theme/packs';
import type { Palette } from '@/theme/tokens';

export const WIDGET_NAMES = {
  reading: 'LumeReading',
  goal: 'LumeGoal',
  shortcut: 'LumeShortcut',
  queue: 'LumeQueue',
  recommend: 'LumeRecommend',
  streak: 'LumeStreak',
  monthStats: 'LumeMonthStats',
} as const;

export type LumeWidgetName = (typeof WIDGET_NAMES)[keyof typeof WIDGET_NAMES];

export const ALL_WIDGET_NAMES: readonly LumeWidgetName[] = Object.values(WIDGET_NAMES);

export interface WidgetTheme {
  bgFrom: `#${string}`;
  bgTo: `#${string}`;
  neutralFrom: `#${string}`;
  neutralTo: `#${string}`;
  surface: `#${string}`;
  tile: `#${string}`;
  border: `#${string}`;
  waveDark: `#${string}`;
  waveBright: `#${string}`;
  waveRim: `#${string}`;
  track: `#${string}`;
  pillBg: `#${string}`;
  pillFg: `#${string}`;
  text: `#${string}`;
  muted: `#${string}`;
  faint: `#${string}`;
  accent: `#${string}`;
  accentDeep: `#${string}`;
  accentBright: `#${string}`;
  onAccent: `#${string}`;
  paperEdge: `#${string}`;
  paperShadow: `#${string}`;
  isLight: boolean;
}

/**
 * Deriva a paleta atmosférica dos widgets diretamente dos tokens do tema do Lume.
 * Em AMOLED/Escuro, produz o brilho quente carmesim-mogno editorial do conceito;
 * no tema Claro, mantém superfície pergaminho suave com contraste AA.
 */
export function deriveWidgetTheme(c: Palette, accent: string, isLight: boolean): WidgetTheme {
  const darkBase = isLight ? mix(c.surface2, accent, 0.05) : mix(c.surface, accent, 0.22);
  const deepBase = isLight ? c.surface : mix(c.bg, accent, 0.08);
  const neutralFrom = isLight ? c.surface2 : mix(c.surface2, c.surface, 0.35);
  const neutralTo = isLight ? c.surface : mix(c.surface, c.bg, 0.5);
  const pillBg = isLight ? c.text : mix(c.text, c.surface2, 0.04);
  return {
    bgFrom: darkBase as `#${string}`,
    bgTo: deepBase as `#${string}`,
    neutralFrom: neutralFrom as `#${string}`,
    neutralTo: neutralTo as `#${string}`,
    surface: (isLight ? c.surface2 : mix(c.surface2, accent, 0.1)) as `#${string}`,
    tile: (isLight ? c.surface3 : mix(c.surface2, c.bg, 0.35)) as `#${string}`,
    border: (isLight ? mix(c.border, accent, 0.14) : mix(c.border, accent, 0.34)) as `#${string}`,
    waveDark: mix(deepBase, accent, isLight ? 0.2 : 0.42) as `#${string}`,
    waveBright: mix(darkBase, accent, isLight ? 0.38 : 0.78) as `#${string}`,
    waveRim: mix(accent, c.text, isLight ? 0.12 : 0.28) as `#${string}`,
    track: (isLight ? c.surface3 : mix(c.surface3, c.text, 0.14)) as `#${string}`,
    pillBg: pillBg as `#${string}`,
    pillFg: readableOn(pillBg) as `#${string}`,
    text: c.text as `#${string}`,
    muted: c.dim as `#${string}`,
    faint: c.faint as `#${string}`,
    accent: accent as `#${string}`,
    accentDeep: mix(accent, c.bg, isLight ? 0.22 : 0.46) as `#${string}`,
    accentBright: mix(accent, c.text, isLight ? 0.05 : 0.22) as `#${string}`,
    onAccent: readableOn(accent) as `#${string}`,
    paperEdge: mix(c.text, c.surface2, isLight ? 0.12 : 0.1) as `#${string}`,
    paperShadow: mix(c.bg, c.dim, 0.42) as `#${string}`,
    isLight,
  };
}

/** Livro mais recente em leitura e total de minutos do dia local. */
export function readingSummary(books: readonly Book[], sessions: readonly ReadingSession[], today: string) {
  const book = books
    .filter((item) => statusOf(item) === 'reading')
    .sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0))[0];
  const minutes = sessions
    .filter((session) => session.day === today)
    .reduce((sum, session) => sum + session.minutes, 0);
  const progress = book ? Math.round(progressOf(book) * 100) : 0;
  return { book, minutes: Math.round(minutes), progress };
}

/** Livros da fila "Quero ler" (ou próximos não lidos) para o widget Próximas leituras. */
export function queueSummary(books: readonly Book[], limit = 5): Book[] {
  const queued = wantToRead(books);
  if (queued.length > 0) return queued.slice(0, limit);
  return books
    .filter((b) => statusOf(b) === 'unread')
    .sort((a, b) => b.addedAt - a.addedAt)
    .slice(0, limit);
}

function shiftDay(isoDay: string, deltaDays: number): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return dayKey(dt);
}

export interface StreakPill {
  dayNumber: number;
  label: string;
  active: boolean;
}

/** Calcula a sequência atual de dias lidos e gera as 7 pílulas numeradas (01..07 ou janela da sequência). */
export function streakSummary(sessions: readonly ReadingSession[], today: string): {
  days: number;
  pills: StreakPill[];
} {
  const activeDays = new Set<string>();
  for (const s of sessions) {
    if (s.minutes > 0 && s.day) activeDays.add(s.day);
  }

  let cursor = today;
  if (!activeDays.has(cursor)) {
    const yesterday = shiftDay(today, -1);
    if (activeDays.has(yesterday)) cursor = yesterday;
  }

  let streak = 0;
  while (activeDays.has(cursor)) {
    streak += 1;
    cursor = shiftDay(cursor, -1);
    if (streak > 999) break;
  }

  const startNum = streak > 7 ? streak - 6 : 1;
  const pills: StreakPill[] = Array.from({ length: 7 }, (_, idx) => {
    const num = startNum + idx;
    return {
      dayNumber: num,
      label: String(num).padStart(2, '0'),
      active: num <= streak,
    };
  });

  return { days: streak, pills };
}

/** Livros concluídos no mês atual + barras proporcionais de ritmo nas últimas semanas. */
export function monthStatsSummary(
  books: readonly Book[],
  sessions: readonly ReadingSession[],
  today: string,
  barCount = 5,
): { booksFinishedMonth: number; bars: number[] } {
  const [year, month] = today.split('-').map(Number);
  const booksFinishedMonth = books.filter((b) => {
    if (!b.finishedAt) return false;
    const dt = new Date(b.finishedAt);
    return dt.getFullYear() === year && dt.getMonth() + 1 === month;
  }).length;

  const count = Math.max(5, barCount);
  const buckets = Array.from({ length: count }, () => 0);
  const dayToBucket = new Map<string, number>();
  for (let i = 0; i < count * 7; i++) {
    const d = shiftDay(today, -i);
    const bucketIndex = count - 1 - Math.floor(i / 7);
    dayToBucket.set(d, bucketIndex);
  }
  for (const s of sessions) {
    const b = dayToBucket.get(s.day);
    if (b !== undefined && s.minutes > 0) buckets[b] += s.minutes;
  }
  const maxVal = Math.max(...buckets, 0);
  const fallback = [0.22, 0.38, 0.56, 0.82, 0.68, 0.92, 0.78].slice(-count);
  const bars =
    maxVal > 0
      ? buckets.map((v) => Math.max(0.2, Math.round((v / maxVal) * 100) / 100))
      : fallback;

  return { booksFinishedMonth, bars };
}

/** Seleciona a recomendação ativa do cache offline do Descobrir para o widget de Recomendações. */
export function recommendationSummary(
  items: readonly RecommendedBook[],
  index = 0,
): { item?: RecommendedBook; index: number; total: number } {
  const pool = items.slice(0, 3);
  if (!pool.length) return { item: undefined, index: 0, total: 0 };
  const safeIdx = ((index % pool.length) + pool.length) % pool.length;
  return { item: pool[safeIdx], index: safeIdx, total: pool.length };
}
