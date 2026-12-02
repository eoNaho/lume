import { dayKey } from '@/core/date';
import { deviceLanguages, resolveLocale } from '@/core/i18n';
import { defaultPrefs, type Prefs } from '@/core/prefs';
import { COLL } from '@/domain/actions';
import { mergeProgress, type ReadingProgress } from '@/domain/progress';
import type { Book, ReadingSession } from '@/domain/types';
import type { Doc } from '@/data/docStore';
import { Appearance } from 'react-native';
import { THEMES_COLLECTION } from '@/theme/custom';
import { derivePalette, findTheme, type ThemePack } from '@/theme/packs';
import { palettes } from '@/theme/tokens';
import type { ReadingWidgetData } from './ReadingWidget';
import { readingSummary } from './model';

export function widgetData(store: { snapshot<T extends Doc>(collection: string): readonly T[] }): ReadingWidgetData {
  const prefs = { ...defaultPrefs, ...store.snapshot<Prefs>('settings').find((item) => item.id === 'prefs') };
  const { book, minutes } = readingSummary(mergeProgress(store.snapshot<Book>(COLL.books), store.snapshot<ReadingProgress>(COLL.progress)), store.snapshot<ReadingSession>(COLL.sessions), dayKey());
  const customTheme = findTheme(prefs.themeId, store.snapshot<ThemePack>(THEMES_COLLECTION));
  const mode = prefs.mode === 'system' ? (Appearance.getColorScheme() === 'light' ? 'light' : 'amoled') : prefs.mode;
  const colors = customTheme ? derivePalette(customTheme) : palettes[mode] ?? palettes.amoled;
  return { book, minutes, goal: prefs.dailyGoalMin, locale: resolveLocale(prefs.locale, deviceLanguages()), colors };
}
