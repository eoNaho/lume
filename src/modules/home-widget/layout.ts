/**
 * Motor responsivo puro para os 7 widgets Android do Lume.
 * Cada widget adapta proporções, tipografia, quantidade de itens e orientação
 * conforme `width` e `height` reais informados pelo launcher (WIDGET_RESIZED) ou prévia.
 */

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export const WIDGET_FONTS = {
  serif: 'Literata-Regular',
  serifMedium: 'Literata-Medium',
  serifItalic: 'Literata-Italic',
} as const;

export interface ReadingLayout {
  mode: 'compact' | 'standard' | 'expanded';
  radius: number;
  padX: number;
  padY: number;
  gap: number;
  coverW: number;
  coverH: number;
  titleSize: number;
  authorSize: number;
  metaSize: number;
  showLabel: boolean;
  showAuthor: boolean;
  showGoalHint: boolean;
  playSize: number;
  barH: number;
}

export function readingLayout(w: number, h: number): ReadingLayout {
  const compact = h < 128 || w < 252;
  // A altura informada pelo launcher costuma ser a MAIOR possível (a célula real pode ser ~20 dp menor):
  // só a altura decide crescer a tipografia, e o conteúdo do modo padrão cabe em 110 dp.
  const expanded = !compact && h >= 205;
  const mode = compact ? 'compact' : expanded ? 'expanded' : 'standard';
  const padX = compact ? 12 : expanded ? 18 : 15;
  const padY = compact ? 10 : expanded ? 16 : 13;
  const gap = compact ? 10 : 14;
  const coverH = Math.max(0, Math.round(Math.min(h - padY * 2, expanded ? 156 : 134)));
  const coverW = Math.max(0, Math.round(Math.min(coverH * 0.67, w * 0.3, expanded ? 104 : 88)));
  const playSize = compact ? 28 : expanded ? 40 : 36;
  return {
    mode,
    radius: compact ? 20 : 26,
    padX,
    padY,
    gap,
    coverW,
    coverH,
    titleSize: compact ? 16 : expanded ? 25 : 22,
    authorSize: compact ? 11 : expanded ? 14 : 12,
    metaSize: compact ? 10 : expanded ? 12 : 11,
    showLabel: expanded,
    showAuthor: h >= 132,
    showGoalHint: expanded && h >= 210,
    playSize,
    barH: compact ? 6 : 7,
  };
}

export interface GoalLayout {
  orientation: 'horizontal' | 'vertical';
  radius: number;
  pad: number;
  ringSize: number;
  labelSize: number;
  valueSize: number;
  unitSize: number;
  showPercent: boolean;
}

export function goalLayout(w: number, h: number): GoalLayout {
  const horizontal = w > h * 1.32 && h < 145;
  const minSide = Math.min(w, h);
  const ringSize = horizontal
    ? Math.max(0, Math.round(Math.min(h - 24, w * 0.35, 86)))
    : Math.max(0, Math.round(Math.min(minSide * 0.48, h - 70, 118)));
  return {
    orientation: horizontal ? 'horizontal' : 'vertical',
    radius: minSide < 110 ? 20 : 26,
    pad: minSide < 110 ? 10 : 14,
    ringSize,
    labelSize: minSide < 120 ? 10 : minSide > 190 ? 14 : 12,
    valueSize: minSide < 120 ? 17 : minSide > 190 ? 26 : 21,
    unitSize: minSide < 120 ? 11 : minSide > 190 ? 15 : 13,
    showPercent: horizontal || minSide >= 200,
  };
}

export interface ShortcutLayout {
  mode: 'tiny' | 'tile' | 'pill';
  radius: number;
  markW: number;
  markH: number;
  labelSize: number;
}

export function shortcutLayout(w: number, h: number): ShortcutLayout {
  const minSide = Math.min(w, h);
  const pill = w > h * 1.45;
  const tiny = !pill && minSide < 72;
  const mode = pill ? 'pill' : tiny ? 'tiny' : 'tile';
  const markW = pill
    ? Math.round(clamp(h * 0.52, 28, 52))
    : Math.round(clamp(minSide * (tiny ? 0.58 : 0.48), 28, 66));
  return {
    mode,
    radius: clamp(Math.round(minSide * 0.25), 18, 28),
    markW,
    markH: Math.round(markW * 0.72),
    labelSize: pill ? Math.round(clamp(h * 0.24, 15, 22)) : Math.round(clamp(minSide * 0.17, 13, 22)),
  };
}

export interface QueueLayout {
  radius: number;
  padX: number;
  padTop: number;
  maxBooks: number;
  titleSize: number;
  shelfW: number;
  shelfH: number;
  arrowSize: number;
  showHeader: boolean;
}

export function queueLayout(w: number, h: number): QueueLayout {
  const maxBooks = w < 190 ? 2 : w < 265 ? 3 : w < 395 ? 4 : 5;
  const showHeader = h >= 76;
  const padX = w < 220 ? 12 : 16;
  const padTop = showHeader ? (h >= 140 ? 14 : 10) : 6;
  const arrowSize = h < 90 ? 30 : 36;
  const shelfW = Math.max(0, Math.round(w - padX * 2 - arrowSize - 12));
  const shelfH = Math.max(0, Math.min(132, Math.round(h - (showHeader ? padTop + 22 : padTop + 4))));
  return {
    radius: h < 92 ? 20 : 24,
    padX,
    padTop,
    maxBooks,
    titleSize: h >= 140 ? 18 : 15,
    shelfW,
    shelfH,
    arrowSize,
    showHeader,
  };
}

export interface RecommendLayout {
  mode: 'compact' | 'standard' | 'expanded';
  radius: number;
  padX: number;
  padY: number;
  coverW: number;
  coverH: number;
  titleSize: number;
  authorSize: number;
  descSize: number;
  descLines: number;
  showDesc: boolean;
  showReason: boolean;
  arrowSize: number;
  dotSize: number;
}

export function recommendLayout(w: number, h: number): RecommendLayout {
  const compact = h < 130 || w < 252;
  // A altura informada pelo launcher costuma ser a MAIOR possível (a célula real pode ser ~20 dp menor):
  // só a altura decide crescer a tipografia, e o conteúdo do modo padrão cabe em 110 dp.
  const expanded = !compact && h >= 205;
  const mode = compact ? 'compact' : expanded ? 'expanded' : 'standard';
  const padX = compact ? 12 : expanded ? 18 : 16;
  const padY = compact ? 10 : expanded ? 16 : 14;
  const coverH = Math.max(0, Math.round(Math.min(h - padY, expanded ? 188 : 152)));
  const coverW = Math.max(0, Math.round(Math.min(coverH * 0.67, w * 0.3, expanded ? 122 : 102)));
  return {
    mode,
    radius: compact ? 20 : 26,
    padX,
    padY,
    coverW,
    coverH,
    titleSize: compact ? 16 : expanded ? 25 : 22,
    authorSize: compact ? 11 : expanded ? 13 : 11,
    descSize: expanded ? 12 : 11,
    descLines: expanded ? 3 : 2,
    showDesc: !compact && h >= 134,
    showReason: expanded && h >= 210,
    arrowSize: compact ? 28 : expanded ? 38 : 34,
    dotSize: compact ? 6 : 7,
  };
}

export interface StreakLayout {
  radius: number;
  padX: number;
  padY: number;
  pillCount: number;
  pillHeight: number;
  pillRadius: number;
  pillGap: number;
  flameSize: number;
  titleSize: number;
  daysSize: number;
  pillTextSize: number;
  showCheck: boolean;
  showHint: boolean;
}

export function streakLayout(w: number, h: number): StreakLayout {
  const pillCount = w < 146 ? 5 : 7;
  const tall = h >= 142;
  const wide = w >= 240;
  return {
    radius: h < 92 ? 18 : 22,
    padX: wide ? 14 : 10,
    padY: tall ? 14 : 9,
    pillCount,
    pillHeight: Math.round(clamp(h * (tall ? 0.34 : 0.39), 28, 48)),
    pillRadius: wide ? 8 : 6,
    pillGap: wide ? 6 : 3,
    flameSize: wide || tall ? 26 : 21,
    titleSize: wide ? 12 : 10,
    daysSize: wide || tall ? 18 : 15,
    pillTextSize: wide ? 11 : 9,
    showCheck: h >= 82,
    showHint: tall,
  };
}

export interface MonthStatsLayout {
  mode: 'compact' | 'standard' | 'tall';
  radius: number;
  padX: number;
  padY: number;
  barCount: number;
  barsW: number;
  barsH: number;
  titleSize: number;
  countSize: number;
  unitSize: number;
}

export function monthStatsLayout(w: number, h: number): MonthStatsLayout {
  const tall = h >= 142 && w < 260;
  const compact = !tall && w < 155;
  const mode = tall ? 'tall' : compact ? 'compact' : 'standard';
  const barCount = w >= 260 ? 7 : 5;
  const padX = w >= 240 ? 15 : 12;
  const padY = tall ? 14 : 10;
  const barsW = tall
    ? Math.max(88, Math.round(w - padX * 2))
    : Math.round(clamp(w * (w >= 260 ? 0.44 : 0.38), 54, 150));
  const barsH = tall
    ? Math.round(clamp(h * 0.42, 48, 86))
    : Math.round(clamp(h - padY * 2 - 22, 38, 88));
  return {
    mode,
    radius: h < 92 ? 18 : 22,
    padX,
    padY,
    barCount,
    barsW,
    barsH,
    titleSize: w >= 240 ? 12 : 10,
    countSize: w >= 240 || tall ? 30 : 25,
    unitSize: w >= 240 || tall ? 16 : 13,
  };
}
