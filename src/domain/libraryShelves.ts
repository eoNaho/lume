import { plain } from './bookQuery';
import { authorKey, displayAuthor } from './author';
import { seriesGroups, seriesKey } from './series';
import type { Book } from './types';

/** Prateleira da estante: nome, livros (na ordem recebida) e id estável. */
export type LibraryShelf = [label: string, books: Book[], id: string];

const PLACEHOLDER_GENRES = new Set(['importados', 'imported']);

/** Artigos e conjunções que não distinguem o nome de uma série no título. */
const TITLE_SKIP = new Set([
  'a', 'o', 'os', 'as', 'um', 'uma', 'uns', 'umas',
  'the', 'an', 'of', 'and', 'de', 'da', 'do', 'das', 'dos', 'e', 'y',
  'la', 'le', 'les', 'el', 'los', 'las', 'du', 'des',
]);

/** Gênero que o import coloca quando o arquivo não diz o gênero. */
export function isPlaceholderGenre(genre: string) {
  const key = plain(genre);
  return !key || PLACEHOLDER_GENRES.has(key);
}

function titlePrefix(title: string): { key: string; label: string } | undefined {
  const picked: string[] = [];
  for (const raw of title.trim().split(/\s+/)) {
    const word = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    const key = plain(word).replace(/[^a-z0-9]+/g, '');
    if (!key || TITLE_SKIP.has(key)) continue;
    picked.push(word);
    if (picked.length === 2) break;
  }
  if (picked.length < 2) return undefined;
  const label = picked.join(' ');
  return { key: plain(label), label };
}

/**
 * Na visão por gênero, um gênero de verdade continua uma prateleira.
 * "Importados" (o padrão de quem entrou sem gênero) se abre:
 * série gravada no livro, títulos que começam igual (mesmo autor) e, no resto, autor com dois livros ou mais.
 */
export function libraryGenreShelves(books: readonly Book[], locale = 'pt-BR'): LibraryShelf[] {
  const byGenre = new Map<string, { label: string; books: Book[] }>();
  for (const book of books) {
    const label = book.genre.trim();
    const key = plain(label) || 'empty';
    const bucket = byGenre.get(key);
    if (bucket) bucket.books.push(book);
    else byGenre.set(key, { label: label || key, books: [book] });
  }

  const named: LibraryShelf[] = [];
  const loose: LibraryShelf[] = [];
  for (const [key, bucket] of byGenre) {
    if (!isPlaceholderGenre(bucket.label)) {
      named.push([bucket.label, bucket.books, `genre:${key}`]);
      continue;
    }
    const split = splitPlaceholder(bucket.books);
    named.push(...split.promoted);
    if (split.rest.length) loose.push([bucket.label, split.rest, `genre:${key}`]);
  }

  const byText = (a: string, b: string) => a.localeCompare(b, locale, { sensitivity: 'base' });
  named.sort((a, b) => byText(a[0], b[0]) || a[2].localeCompare(b[2]));
  loose.sort((a, b) => byText(a[0], b[0]));
  return [...named, ...loose];
}

function splitPlaceholder(books: Book[]): { promoted: LibraryShelf[]; rest: Book[] } {
  const promoted: LibraryShelf[] = [];
  const taken = new Set<string>();
  const seriesShelves = new Map<string, Book[]>();

  for (const group of seriesGroups(books)) {
    const list = [...group.books];
    seriesShelves.set(group.key, list);
    for (const book of list) taken.add(book.id);
    promoted.push([group.name, list, `series:${group.key}`]);
  }

  for (const book of books) {
    if (taken.has(book.id)) continue;
    const title = plain(book.title);
    for (const [key, list] of seriesShelves) {
      if (title === key || title.startsWith(`${key} `) || title.startsWith(`${key}:`)) {
        list.push(book);
        taken.add(book.id);
        break;
      }
    }
  }

  const byAuthor = new Map<string, Book[]>();
  for (const book of books) {
    if (taken.has(book.id)) continue;
    const key = authorKey(book.author);
    if (!key) continue;
    const list = byAuthor.get(key);
    if (list) list.push(book);
    else byAuthor.set(key, [book]);
  }

  for (const [authorKey, list] of byAuthor) {
    if (list.length < 2) continue;
    const byPrefix = new Map<string, { label: string; books: Book[] }>();
    for (const book of list) {
      const prefix = titlePrefix(book.title);
      if (!prefix) continue;
      const series = seriesShelves.get(seriesKey(prefix.label));
      if (series) {
        series.push(book);
        taken.add(book.id);
        continue;
      }
      const group = byPrefix.get(prefix.key);
      if (group) group.books.push(book);
      else byPrefix.set(prefix.key, { label: prefix.label, books: [book] });
    }
    for (const [prefixKey, group] of byPrefix) {
      if (group.books.length < 2) continue;
      for (const book of group.books) taken.add(book.id);
      promoted.push([group.label, group.books, `title:${authorKey}:${prefixKey}`]);
    }
  }

  const afterTitle = new Map<string, { label: string; books: Book[] }>();
  for (const book of books) {
    if (taken.has(book.id)) continue;
    const key = authorKey(book.author);
    const label = displayAuthor(book.author);
    if (!key) continue;
    const group = afterTitle.get(key);
    if (group) group.books.push(book);
    else afterTitle.set(key, { label, books: [book] });
  }
  for (const [key, group] of afterTitle) {
    if (group.books.length < 2) continue;
    for (const book of group.books) taken.add(book.id);
    promoted.push([group.label, group.books, `author:${key}`]);
  }

  return { promoted, rest: books.filter((book) => !taken.has(book.id)) };
}
