import { Appearance } from 'react-native';
import { dayKey } from '@/core/date';
import { deviceLanguages, resolveLocale } from '@/core/i18n';
import { defaultPrefs, type Prefs } from '@/core/prefs';
import type { RecommendedBook } from '@/data/discover/types';
import type { Doc } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import { mergeProgress, type ReadingProgress } from '@/domain/progress';
import type { Book, ReadingSession } from '@/domain/types';
import { THEMES_COLLECTION } from '@/theme/custom';
import { derivePalette, findTheme, type ThemePack } from '@/theme/packs';
import { DEFAULT_ACCENT, palettes } from '@/theme/tokens';
import {
  deriveWidgetTheme,
  monthStatsSummary,
  queueSummary,
  readingSummary,
  recommendationSummary,
  streakSummary,
} from './model';
import type { WidgetBundle } from './types';

const DISCOVER_CACHE_KEY = 'discover.feed.v1';
const REC_INDEX_KEY = 'widget.recIndex';

export interface WidgetStoreReader {
  snapshot<T extends Doc>(collection: string): readonly T[];
  getMeta?(key: string): Promise<string | null>;
  setMeta?(key: string, value: string): Promise<void>;
}

/** Lê a lista mais recente de recomendações guardadas offline pelo Descobrir. */
export async function readCachedRecommendations(store: Pick<WidgetStoreReader, 'getMeta'>): Promise<RecommendedBook[]> {
  if (!store.getMeta) return [];
  try {
    const raw = await store.getMeta(DISCOVER_CACHE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
    const entries = Object.values(parsed as Record<string, { at?: number; items?: unknown }>)
      .filter((entry) => entry && Array.isArray(entry.items) && entry.items.length > 0)
      .sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
    const latest = entries[0]?.items;
    if (!Array.isArray(latest)) return [];
    return latest.filter(
      (item): item is RecommendedBook =>
        Boolean(item && typeof item === 'object' && typeof (item as RecommendedBook).title === 'string' && typeof (item as RecommendedBook).author === 'string'),
    );
  } catch {
    return [];
  }
}

export async function readRecommendationIndex(store: Pick<WidgetStoreReader, 'getMeta'>): Promise<number> {
  if (!store.getMeta) return 0;
  try {
    const raw = await store.getMeta(REC_INDEX_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

export async function advanceRecommendationIndex(store: Pick<WidgetStoreReader, 'getMeta' | 'setMeta'>): Promise<number> {
  const current = await readRecommendationIndex(store);
  const next = (current + 1) % 3;
  if (store.setMeta) await store.setMeta(REC_INDEX_KEY, String(next));
  return next;
}

/** Constrói todos os dados dos 7 widgets de forma síncrona a partir de um store já carregado. */
export function buildWidgetBundle(
  store: Pick<WidgetStoreReader, 'snapshot'>,
  recommendations: readonly RecommendedBook[] = [],
  recIndex = 0,
): WidgetBundle {
  const prefs = { ...defaultPrefs, ...store.snapshot<Prefs>('settings').find((item) => item.id === 'prefs') };
  const books = mergeProgress(
    store.snapshot<Book>(COLL.books),
    store.snapshot<ReadingProgress>(COLL.progress),
  );
  const sessions = store.snapshot<ReadingSession>(COLL.sessions);
  const today = dayKey();

  const { book, minutes, progress } = readingSummary(books, sessions, today);
  const queue = queueSummary(books, 5);
  const streak = streakSummary(sessions, today);
  const monthStats = monthStatsSummary(books, sessions, today, 7);
  const rec = recommendationSummary(recommendations, recIndex);

  const customTheme = findTheme(prefs.themeId, store.snapshot<ThemePack>(THEMES_COLLECTION));
  const mode = prefs.mode === 'system' ? (Appearance.getColorScheme() === 'light' ? 'light' : 'amoled') : prefs.mode;
  const colors = customTheme ? derivePalette(customTheme) : palettes[mode] ?? palettes.amoled;
  const accent = customTheme?.accent ?? prefs.accent ?? DEFAULT_ACCENT;
  const isLight = customTheme ? customTheme.base === 'light' : mode === 'light';
  const theme = deriveWidgetTheme(colors, accent, isLight);

  return {
    locale: resolveLocale(prefs.locale, deviceLanguages()),
    theme,
    colors,
    book,
    progress,
    minutes,
    goal: prefs.dailyGoalMin,
    queue,
    streakDays: streak.days,
    streakPills: streak.pills,
    booksFinishedMonth: monthStats.booksFinishedMonth,
    monthBars: monthStats.bars,
    recommendation: rec.item,
    recommendationIndex: rec.index,
    recommendationTotal: rec.total,
  };
}

/** Carrega os dados completos dos 7 widgets, incluindo cache offline do Descobrir. */
export async function loadWidgetBundle(store: WidgetStoreReader): Promise<WidgetBundle> {
  const [recs, recIndex] = await Promise.all([
    readCachedRecommendations(store),
    readRecommendationIndex(store),
  ]);
  return buildWidgetBundle(store, recs, recIndex);
}

/** Compatibilidade com chamadas síncronas anteriores. */
export function widgetData(store: Pick<WidgetStoreReader, 'snapshot'>): WidgetBundle {
  return buildWidgetBundle(store);
}
