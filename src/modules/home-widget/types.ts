import type { Locale } from '@/core/i18n';
import type { RecommendedBook } from '@/data/discover/types';
import type { Book } from '@/domain/types';
import type { Palette } from '@/theme/tokens';
import type { StreakPill, WidgetTheme } from './model';

export interface WidgetBundle {
  locale: Locale;
  theme: WidgetTheme;
  colors: Palette;
  book?: Book;
  progress: number;
  minutes: number;
  goal: number;
  queue: Book[];
  streakDays: number;
  streakPills: StreakPill[];
  booksFinishedMonth: number;
  monthBars: number[];
  recommendation?: RecommendedBook;
  recommendationIndex: number;
  recommendationTotal: number;
}

export interface WidgetSizeProps {
  width?: number;
  height?: number;
}

export function isValidImageUri(uri?: string): uri is `http:${string}` | `https:${string}` | `data:image${string}` {
  return Boolean(uri && (uri.startsWith('data:image') || uri.startsWith('https://') || uri.startsWith('http://')));
}
