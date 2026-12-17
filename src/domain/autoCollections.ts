import { canonicalLanguage, plain } from './bookQuery';
import { authorKey, displayAuthor } from './author';
import { isPlaceholderGenre } from './libraryShelves';
import { seriesGroups } from './series';
import type { Book, BookFormat } from './types';

export const AUTO_COLLECTION_KINDS = ['series', 'genre', 'author', 'tag', 'format', 'language', 'year'] as const;
export type AutoCollectionKind = (typeof AUTO_COLLECTION_KINDS)[number];

export type AutoCollectionRules = Record<AutoCollectionKind, boolean>;

/** Série, gênero, autor e tags ligados; formato, idioma e ano só se a pessoa pedir. */
export const DEFAULT_AUTO_COLLECTION_RULES: AutoCollectionRules = {
  series: true,
  genre: true,
  author: true,
  tag: true,
  format: false,
  language: false,
  year: false,
};

export interface AutoCollection {
  id: string;
  kind: AutoCollectionKind;
  key: string;
  name: string;
  bookIds: string[];
}

const FORMATS: readonly BookFormat[] = ['epub', 'pdf', 'cbz', 'txt', 'audio'];

export function isAutoCollectionKind(value: string): value is AutoCollectionKind {
  return (AUTO_COLLECTION_KINDS as readonly string[]).includes(value);
}

export function normalizeAutoCollectionRules(value: unknown): AutoCollectionRules {
  const src = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const out = { ...DEFAULT_AUTO_COLLECTION_RULES };
  for (const kind of AUTO_COLLECTION_KINDS) {
    if (typeof src[kind] === 'boolean') out[kind] = src[kind];
  }
  return out;
}

export function autoCollectionId(kind: AutoCollectionKind, key: string) {
  return `auto:${kind}:${key}`;
}

export function parseAutoCollectionId(id: string): { kind: AutoCollectionKind; key: string } | undefined {
  const parts = id.split(':');
  if (parts[0] !== 'auto' || parts.length < 3 || !isAutoCollectionKind(parts[1])) return undefined;
  return { kind: parts[1], key: parts.slice(2).join(':') };
}

/**
 * Agrupa a estante pelos metadados ligados nas regras.
 * A associação não é gravada: muda sozinha quando o livro muda de série, gênero, tags…
 */
export function deriveAutoCollections(
  books: readonly Book[],
  rulesInput?: unknown,
  locale = 'pt-BR',
): AutoCollection[] {
  const rules = normalizeAutoCollectionRules(rulesInput);
  const byId = new Map<string, AutoCollection>();
  const add = (kind: AutoCollectionKind, key: string, name: string, bookId: string) => {
    if (!key || !name) return;
    const id = autoCollectionId(kind, key);
    let group = byId.get(id);
    if (!group) {
      group = { id, kind, key, name, bookIds: [] };
      byId.set(id, group);
    }
    if (!group.bookIds.includes(bookId)) group.bookIds.push(bookId);
  };

  if (rules.series) {
    for (const group of seriesGroups(books)) {
      for (const book of group.books) add('series', group.key, group.name, book.id);
    }
  }

  for (const book of books) {
    if (rules.genre) {
      const name = book.genre.trim();
      const key = plain(name);
      if (key && !isPlaceholderGenre(name)) add('genre', key, name, book.id);
    }
    if (rules.author) {
      const name = displayAuthor(book.author);
      const key = authorKey(name);
      if (key) add('author', key, name, book.id);
    }
    if (rules.tag) {
      for (const tag of book.tags ?? []) {
        const name = tag.trim();
        const key = plain(name);
        if (key) add('tag', key, name, book.id);
      }
    }
    if (rules.format && FORMATS.includes(book.format)) add('format', book.format, book.format, book.id);
    if (rules.language && book.language?.trim()) {
      const key = canonicalLanguage(book.language);
      add('language', key, key, book.id);
    }
    if (rules.year && typeof book.year === 'number' && Number.isFinite(book.year) && book.year >= 1000 && book.year <= 2100) {
      const name = String(Math.trunc(book.year));
      add('year', name, name, book.id);
    }
  }

  const byKind = new Map<AutoCollectionKind, AutoCollection[]>();
  for (const group of byId.values()) {
    const list = byKind.get(group.kind);
    if (list) list.push(group);
    else byKind.set(group.kind, [group]);
  }
  const out: AutoCollection[] = [];
  for (const kind of AUTO_COLLECTION_KINDS) {
    const list = byKind.get(kind);
    if (!list) continue;
    list.sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' }) || a.key.localeCompare(b.key));
    out.push(...list);
  }
  return out;
}
