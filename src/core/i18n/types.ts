/** Tipos do i18n sem React Native: podem ser importados por testes e por código puro. */

export const LOCALES = ['pt', 'en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
/** `system` segue o idioma do aparelho. */
export type LocalePref = 'system' | Locale;

export type MsgParams = Record<string, string | number | undefined>;
/** Uma mensagem é texto com `{marcadores}` ou uma função, para plurais e concordância. */
export type Msg = string | ((p: MsgParams) => string);
/** Dicionário sem lista fechada de chaves (usado só para checar os valores do português). */
export type Dict = Record<string, Msg>;

export const LOCALE_LABEL: Record<Locale, string> = {
  pt: 'Português',
  en: 'English',
  es: 'Español',
};
