import { useCallback, useMemo } from 'react';
import { getLocales, useLocales } from 'expo-localization';
import { usePrefs } from '@/core/prefs';
import {
  resolveLocale,
  setDictionaries,
  translate,
  type Locale,
  type LocalePref,
  type MessageKey,
  type MsgParams,
  type Translate,
} from './core';
import { pt } from './locales/pt';
import { en } from './locales/en';
import { es } from './locales/es';

setDictionaries({ pt, en, es });

export {
  LOCALES,
  LOCALE_LABEL,
  formatDate,
  formatNumber,
  greetingKey,
  plural,
  resolveLocale,
  translate,
  type Locale,
  type LocalePref,
  type MessageKey,
  type MsgParams,
  type Translate,
} from './core';

/** Idiomas do aparelho, em ordem de preferência. */
export function deviceLanguages(): string[] {
  try {
    return getLocales().map((l) => l.languageCode ?? l.languageTag);
  } catch {
    return [];
  }
}

/** Idioma em uso agora. Reage à troca em Ajustes. */
export function useLocale(): Locale {
  const pref = usePrefs((s) => s.prefs.locale);
  const locales = useLocales();
  return useMemo(() => resolveLocale(pref, locales.map((item) => item.languageCode ?? item.languageTag)), [pref, locales]);
}

/** Traduz dentro de componentes. A função muda quando o idioma muda, então a tela se atualiza sozinha. */
export function useT(): Translate {
  const locale = useLocale();
  return useCallback((key: MessageKey, params?: MsgParams) => translate(locale, key, params), [locale]);
}

/** Para código fora de React (notificações, textos compartilhados). Prefira `useT()` em telas. */
export function tNow(key: MessageKey, params?: MsgParams): string {
  const pref = usePrefs.getState().prefs.locale;
  return translate(resolveLocale(pref, deviceLanguages()), key, params);
}
