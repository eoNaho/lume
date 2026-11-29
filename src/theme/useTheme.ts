import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { usePrefs } from '@/core/prefs';
import { useCustomThemes } from './custom';
import { derivePalette, findTheme, readableOn } from './packs';
import { palettes, type Palette, type ResolvedMode } from './tokens';

export interface Theme {
  c: Palette;
  accent: string;
  mode: ResolvedMode;
  isLight: boolean;
}

/**
 * Tema atual. Se há um tema escolhido (embutido ou da pessoa), ele manda: a paleta sai das 3 cores dele.
 * Sem tema, vale o modo: no "system", escuro vira AMOLED e claro vira creme.
 */
export function useTheme(): Theme {
  const mode = usePrefs((s) => s.prefs.mode);
  const accent = usePrefs((s) => s.prefs.accent);
  const themeId = usePrefs((s) => s.prefs.themeId);
  const custom = useCustomThemes((s) => s.list);
  const scheme = useColorScheme();

  const pack = useMemo(() => findTheme(themeId, custom), [themeId, custom]);
  const derived = useMemo(() => (pack ? derivePalette(pack) : null), [pack]);
  const resolved: ResolvedMode = mode === 'system' ? (scheme === 'light' ? 'light' : 'amoled') : mode;
  // o texto sobre o destaque segue a cor escolhida: bege claro some em destaque claro
  const plain = useMemo(() => ({ ...palettes[resolved], onAccent: readableOn(accent) }), [resolved, accent]);
  if (pack && derived) {
    return { c: derived, accent: pack.accent, mode: pack.base === 'light' ? 'light' : 'dark', isLight: pack.base === 'light' };
  }
  return { c: plain, accent, mode: resolved, isLight: resolved === 'light' };
}
