import type { Prefs } from '@/core/prefs';

/**
 * Ajustes de leitura por livro. Um PDF técnico e um romance pedem fonte, margem e zoom diferentes;
 * com "só neste livro" ligado, estes ajustes ficam guardados no livro e o resto segue o global.
 * Tema, brilho, orientação e teclas de volume são do aparelho e continuam globais.
 */
export const BOOK_SETTING_KEYS = [
  'readerFont',
  'readerSize',
  'readerLineSpacing',
  'readerJustify',
  'readerHyphenate',
  'readerMargin',
  'readerPdfZoom',
  'readerPaged',
  'readerColumns',
  'readerIndent',
  'readerParagraphGap',
  'readerWeight',
  'readerPdfScroll',
  'readerPdfCrop',
] as const satisfies readonly (keyof Prefs)[];

export type BookSettingKey = (typeof BOOK_SETTING_KEYS)[number];
export type BookSettingValues = Partial<Pick<Prefs, BookSettingKey>>;

/** Documento da coleção `readerSettings` (id = id do livro). Existir = "só neste livro" ligado. */
export interface BookReaderSettings {
  id: string;
  values: BookSettingValues;
}

const KEYS = new Set<string>(BOOK_SETTING_KEYS);
export const isBookSettingKey = (k: string): k is BookSettingKey => KEYS.has(k);

/** Só as chaves por livro, com o mesmo tipo do valor global (ignora o que veio estragado da sincronização). */
export function sanitizeBookValues(values: unknown, prefs: Prefs): BookSettingValues {
  if (!values || typeof values !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values as Record<string, unknown>)) {
    if (isBookSettingKey(k) && typeof v === typeof prefs[k]) out[k] = v;
  }
  return out as BookSettingValues;
}

/** Preferências que o leitor usa para este livro: as globais com as do livro por cima. */
export function effectiveReaderPrefs(prefs: Prefs, book: BookReaderSettings | undefined): Prefs {
  if (!book) return prefs;
  const values = sanitizeBookValues(book.values, prefs);
  return Object.keys(values).length ? { ...prefs, ...values } : prefs;
}

/** Ao ligar "só neste livro": parte dos valores que a pessoa está vendo agora. */
export function snapshotBookValues(prefs: Prefs): BookSettingValues {
  const out: Record<string, unknown> = {};
  for (const k of BOOK_SETTING_KEYS) out[k] = prefs[k];
  return out as BookSettingValues;
}

/** Divide uma mudança: o que é do livro (quando "só neste livro" está ligado) e o que continua global. */
export function splitReaderPatch(patch: Partial<Omit<Prefs, 'id'>>, perBook: boolean): { book: BookSettingValues; global: Partial<Omit<Prefs, 'id'>> } {
  if (!perBook) return { book: {}, global: patch };
  const book: Record<string, unknown> = {};
  const global: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) (isBookSettingKey(k) ? book : global)[k] = v;
  return { book: book as BookSettingValues, global: global as Partial<Omit<Prefs, 'id'>> };
}
