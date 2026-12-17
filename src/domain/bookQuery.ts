import { statusOf, type Book, type BookFormat, type BookStatus } from './types';

/**
 * Busca na estante com campos: `autor:machado narrador:"Ana Lima" serie:duna ano:1990-2000 formato:audio`.
 * O que não é campo vira texto livre (procurado em título, autor, narrador, gênero, série, ISBN e marcadores).
 * `-campo:valor` exclui. Valor com espaço vai entre aspas. Sem acento e sem caixa. Nome de campo desconhecido
 * ("Duna: a saga") fica no texto livre.
 */

export type QueryField = 'title' | 'author' | 'narrator' | 'series' | 'genre' | 'tag' | 'year' | 'format' | 'language' | 'isbn' | 'status';

export interface QueryFilter {
  field: QueryField;
  value: string;
  negate: boolean;
}

export interface BookQuery {
  text: string;
  filters: QueryFilter[];
}

export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

/** Nomes aceitos (pt, en, es), já sem acento. */
const FIELDS: Record<string, QueryField> = {
  titulo: 'title', title: 'title',
  autor: 'author', autora: 'author', author: 'author', por: 'author',
  narrador: 'narrator', narradora: 'narrator', narrator: 'narrator', narracao: 'narrator', voz: 'narrator',
  serie: 'series', series: 'series', saga: 'series',
  genero: 'genre', genre: 'genre',
  tag: 'tag', marcador: 'tag', etiqueta: 'tag',
  ano: 'year', year: 'year',
  formato: 'format', format: 'format', tipo: 'format',
  idioma: 'language', lingua: 'language', language: 'language', lang: 'language',
  isbn: 'isbn',
  status: 'status', estado: 'status',
};

/** Formatos por nome do dia a dia. */
const FORMATS: Record<string, BookFormat[]> = {
  epub: ['epub'], ebook: ['epub'], livro: ['epub', 'pdf', 'txt'],
  pdf: ['pdf'],
  txt: ['txt'], texto: ['txt'],
  audio: ['audio'], audiolivro: ['audio'], audiobook: ['audio'], audiolibro: ['audio'], m4b: ['audio'], mp3: ['audio'],
  hq: ['cbz'], quadrinho: ['cbz'], quadrinhos: ['cbz'], gibi: ['cbz'], comic: ['cbz'], manga: ['cbz'], cbz: ['cbz'], cbr: ['cbz'], cbt: ['cbz'],
};

const STATUSES: Record<string, BookStatus> = {
  lido: 'finished', lidos: 'finished', terminado: 'finished', finished: 'finished', read: 'finished', leido: 'finished',
  lendo: 'reading', reading: 'reading', ouvindo: 'reading', leyendo: 'reading',
  'nao-lido': 'unread', naolido: 'unread', novo: 'unread', unread: 'unread', pendente: 'unread',
};

/** Idiomas comuns: o arquivo pode dizer "por", "pt", "pt-BR" ou "Português". */
const LANGUAGES: Record<string, string[]> = {
  pt: ['pt', 'por', 'portugues', 'portuguese'], en: ['en', 'eng', 'ingles', 'english'], es: ['es', 'spa', 'espanol', 'spanish'],
  fr: ['fr', 'fre', 'fra', 'frances', 'french'], de: ['de', 'ger', 'deu', 'alemao', 'german'], it: ['it', 'ita', 'italiano', 'italian'],
  ja: ['ja', 'jpn', 'japones', 'japanese'],
};
/** Código curto do idioma (`pt`, `en`…) a partir do que veio no arquivo. */
export const canonicalLanguage = (s: string) => {
  const p = plain(s).split(/[-_]/)[0];
  return Object.entries(LANGUAGES).find(([, names]) => names.includes(p))?.[0] ?? p;
};
const languageKey = canonicalLanguage;

export function parseBookQuery(query: string): BookQuery {
  const filters: QueryFilter[] = [];
  const rest: string[] = [];
  // -?campo:"valor com espaço" | -?campo:valor | palavra | "frase"
  const re = /(-?)([\p{L}]+):(?:"([^"]*)"?|(\S+))|"([^"]*)"?|(\S+)/gu;
  for (const m of query.matchAll(re)) {
    const [whole, neg, name, quoted, bare, phrase, word] = m;
    if (name !== undefined) {
      const field = FIELDS[plain(name)];
      const value = (quoted ?? bare ?? '').trim();
      if (field && value) {
        filters.push({ field, value, negate: neg === '-' });
        continue;
      }
      rest.push(whole.replace(/"/g, ''));
    } else rest.push(phrase ?? word ?? '');
  }
  return { text: rest.join(' ').trim(), filters };
}

const has = (field: string | undefined, value: string) => !!field && plain(field).includes(plain(value));

function yearMatches(year: number | undefined, value: string): boolean {
  if (!year) return false;
  const range = value.match(/^(\d{4})?\s*(?:-|\.\.)\s*(\d{4})?$/);
  if (range && (range[1] || range[2])) return year >= Number(range[1] ?? 0) && year <= Number(range[2] ?? 9999);
  const cmp = value.match(/^([<>]=?)(\d{4})$/);
  if (cmp) {
    const n = Number(cmp[2]);
    return cmp[1] === '>' ? year > n : cmp[1] === '>=' ? year >= n : cmp[1] === '<' ? year < n : year <= n;
  }
  return String(year) === value.trim();
}

function filterMatches(book: Book, { field, value }: QueryFilter): boolean {
  switch (field) {
    case 'title': return has(book.title, value);
    case 'author': return has(book.author, value);
    case 'narrator': return has(book.narrator, value);
    case 'series': return has(book.series, value);
    case 'genre': return has(book.genre, value);
    case 'tag': return (book.tags ?? []).some((t) => has(t, value.replace(/^#/, '')));
    case 'isbn': return !!book.isbn && book.isbn.includes(value.replace(/[^\dxX]/g, ''));
    case 'year': return yearMatches(book.year, value);
    case 'language': return !!book.language && languageKey(book.language) === languageKey(value);
    case 'format': return (FORMATS[plain(value)] ?? [plain(value)]).includes(book.format);
    case 'status': {
      const s = STATUSES[plain(value).replace(/\s+/g, '-')];
      return !!s && statusOf(book) === s;
    }
  }
}

/** Já interpretada (para filtrar muitos livros sem reinterpretar a cada um). */
export function bookQueryPredicate(query: string): (book: Book) => boolean {
  const { text, filters } = parseBookQuery(query);
  const term = plain(text);
  return (book) => {
    for (const f of filters) if (filterMatches(book, f) === f.negate) return false;
    return !term || plain([book.title, book.author, book.narrator, book.genre, book.series, book.isbn, ...(book.tags ?? [])].join(' ')).includes(term);
  };
}

/**
 * Quão bem o livro responde ao texto livre da busca (maior = melhor): título igual, começa com,
 * palavra do título começa com, título contém, autor ou série contém. Os filtros de campo não entram.
 */
export function bookScore(book: Pick<Book, 'title' | 'author' | 'series'>, query: string): number {
  const term = plain(parseBookQuery(query).text);
  if (!term) return 0;
  const title = plain(book.title);
  if (title === term) return 5;
  if (title.startsWith(term)) return 4;
  if (title.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(term))) return 3;
  if (title.includes(term)) return 2;
  if (plain(book.author).includes(term) || plain(book.series ?? '').includes(term)) return 1;
  return 0;
}
