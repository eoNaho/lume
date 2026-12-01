/**
 * Núcleo do i18n — sem React Native, para poder ser testado em Node.
 * As telas usam `useT()` (veja `@/core/i18n`); este arquivo só sabe traduzir.
 */
import { pt } from './locales/pt';
import { LOCALES } from './types';
import type { Dict, Locale, LocalePref, Msg, MsgParams } from './types';

export {
  LOCALES,
  LOCALE_LABEL,
  type Dict,
  type Locale,
  type LocalePref,
  type Msg,
  type MsgParams,
} from './types';

/** Chaves disponíveis no português. Todo idioma é confrontado com esta lista pelo teste de paridade. */
export type MessageKey = keyof typeof pt;
/** Dicionário de outro idioma: mesmas chaves do português, todas opcionais (o que faltar cai para o pt). */
export type LocaleDict = Partial<Record<MessageKey, Msg>>;

let activeDicts: Record<Locale, LocaleDict> = { pt, en: {}, es: {} };

/**
 * Registra os dicionários. O app chama uma vez com pt/en/es; os testes podem trocar
 * ou usar um dicionário parcial para conferir o fallback.
 */
export function setDictionaries(dicts: Record<Locale, LocaleDict>) {
  activeDicts = dicts;
}

export function dictionaries(): Record<Locale, LocaleDict> {
  return activeDicts;
}

export function interpolate(template: string, params?: MsgParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (all, name: string) => {
    const value = params[name];
    return value === undefined || value === null ? all : String(value);
  });
}

/**
 * Traduz uma chave. Se o idioma não tiver a chave, cai para o português;
 * se a chave não existir em lugar nenhum, devolve a própria chave (fica visível em vez de virar "undefined").
 */
export function translate(locale: Locale, key: MessageKey | string, params?: MsgParams): string {
  const dict = activeDicts[locale] ?? activeDicts.pt;
  const raw = dict[key as MessageKey] ?? activeDicts.pt[key as MessageKey];
  if (raw === undefined) return key;
  if (typeof raw === 'function') {
    try {
      return raw(params ?? {});
    } catch {
      return key;
    }
  }
  return interpolate(raw, params);
}

/**
 * Escolhe o idioma de exibição: a preferência manda; `system` usa a primeira língua do aparelho
 * que o app fala e, se nenhuma servir, português.
 */
export function resolveLocale(pref: LocalePref | undefined, deviceLanguages: readonly (string | null | undefined)[] = []): Locale {
  if (pref && pref !== 'system' && (LOCALES as readonly string[]).includes(pref)) return pref;
  for (const tag of deviceLanguages) {
    const code = (tag ?? '').toLowerCase().split(/[-_]/)[0];
    if ((LOCALES as readonly string[]).includes(code)) return code as Locale;
  }
  return 'pt';
}

/** Atalho para plurais: `plural(n, 'livro', 'livros')` sem lidar com a contagem dentro da frase. */
export function plural(n: number, one: string, other: string): string {
  return n === 1 ? one : other;
}

/** Formata um número no idioma escolhido (milhar e decimal). */
export function formatNumber(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(n);
}

/** Data curta no idioma escolhido; `options` segue o Intl.DateTimeFormat. */
export function formatDate(date: Date | number, locale: Locale, options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }): string {
  return new Intl.DateTimeFormat(locale, options).format(typeof date === 'number' ? new Date(date) : date);
}

/** Chave de saudação por hora do dia, para o Início traduzir sem depender de texto fixo. */
export function greetingKey(hour: number): MessageKey {
  if (hour < 5) return 'common.greeting.dawn';
  if (hour < 12) return 'common.greeting.morning';
  if (hour < 18) return 'common.greeting.afternoon';
  return 'common.greeting.evening';
}

export type Translate = (key: MessageKey, params?: MsgParams) => string;
