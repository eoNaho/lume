import type { ProviderBook } from './types.js';
import type { SearchFilters } from './types.js';

const LANGUAGE_NAMES: Record<NonNullable<SearchFilters['language']>, string[]> = {
  pt: ['pt', 'por', 'portuguese', 'portugues'],
  en: ['en', 'eng', 'english'],
  es: ['es', 'spa', 'spanish', 'espanol'],
  fr: ['fr', 'fre', 'fra', 'french', 'francais'],
  de: ['de', 'ger', 'deu', 'german', 'deutsch'],
  it: ['it', 'ita', 'italian', 'italiano'],
};

const normalize = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function matchesSearchFilters(book: ProviderBook, filters: SearchFilters = {}): boolean {
  if (filters.language && book.language.trim()) {
    const language = normalize(book.language);
    if (!LANGUAGE_NAMES[filters.language].some((name) => language === normalize(name) || language.startsWith(`${normalize(name)} `))) return false;
  }
  if (filters.fromYear && book.year && book.year < filters.fromYear) return false;
  if (filters.toYear && book.year && book.year > filters.toYear) return false;
  if (filters.format && book.files.length && !book.files.some((file) => file.format === filters.format)) return false;
  return true;
}

export function filterSearchItems(items: ProviderBook[], filters: SearchFilters = {}): ProviderBook[] {
  return items.filter((book) => matchesSearchFilters(book, filters));
}

export function zlibLanguageName(language: SearchFilters['language']): string | undefined {
  return language ? LANGUAGE_NAMES[language][2] ?? LANGUAGE_NAMES[language][0] : undefined;
}

export function openLibraryLanguage(language: SearchFilters['language']): string | undefined {
  return language ? ({ pt: 'por', en: 'eng', es: 'spa', fr: 'fre', de: 'ger', it: 'ita' } as const)[language] : undefined;
}
