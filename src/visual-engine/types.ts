import type { Book as DomainBook } from '@/domain/types';

export type Material = 'paper' | 'hardcover' | 'leather' | 'fabric';
export type Preset = 'fabric' | 'geometric' | 'arch' | 'minimal';

export interface VisualBook {
  id: string;
  isbn?: string;
  title: string;
  author: string;
  /** Capa real (data URI local `book.thumb`, file:// ou URL remota). Nunca inventar se já existir. */
  coverUrl?: string;
  /** Cabeçalhos opcionais para capas protegidas (ex.: catálogo autenticado do servidor Lume). */
  coverHeaders?: Record<string, string>;
  /** Revisão ou hash curto da capa para invalidação de cache. */
  coverRevision?: string;
  pageCount?: number;
  genres: string[];
  description?: string;
  /** Cor de fallback já conhecida do livro no domínio (opcional). */
  fallbackColor?: string;
  fallbackTextColor?: string;
  /** Formato do livro: audiolivro vira fita cassete na prateleira. */
  format?: DomainBook['format'];
  /** 0..1, quanto já foi lido/ouvido. */
  progress?: number;
}

export interface EditorialPalette {
  bg: string;
  bgSecondary: string;
  accent: string;
  fg: string;
  muted: string;
  shadow: string;
  ctaBg: string;
  ctaFg: string;
}

export interface SpineSpec {
  id: string;
  /** Identificador canônico do gênero ou livro. */
  genreId?: string;
  title: string;
  /** Quando definido e a lombada comportar, renderiza texto empilhado horizontalmente no terço inferior. */
  stackedLines?: [string, string];
  color: string;
  textColor: string;
  accentColor?: string;
  width: number;
  height: number;
  material: Material;
  bands?: 'none' | 'double' | 'classic' | 'minimal';
  seed: number;
  /** Audiolivro: fita cassete em pé em vez de lombada. */
  kind?: 'book' | 'cassette';
  /** 0..1 (fita: quanto já passou de um carretel para o outro). */
  progress?: number;
}

export interface Book3DLight {
  intensity: number;
  angle: number;
  ambient: number;
}

export interface Book3DSpec {
  book: VisualBook;
  width: number;
  height: number;
  thickness: number;
  /** Ângulo em graus (8–12° no banner; 0° frontal). Convertido explicitamente para radianos no Skia. */
  rotationDeg: number;
  perspective: number;
  material: Material;
  light: Book3DLight;
  seed: number;
}

export interface BannerSpec {
  book: VisualBook;
  eyebrow: string;
  summary: string;
  ctaLabel: string;
  preset: Preset;
  palette: EditorialPalette;
  seed: number;
}

export interface CuratedCollectionVisual {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  books: VisualBook[];
  palette: EditorialPalette;
  variant: 'light' | 'dark' | 'wine' | 'navy';
  seed: number;
}

/** Converte o `Book` persistido no SQLite do Lume para o contrato do Visual Engine. */
export function toVisualBook(book: DomainBook): VisualBook {
  const genres = [book.genre, ...(book.tags ?? [])].filter((g): g is string => Boolean(g && g.trim()));
  return {
    id: book.id,
    isbn: book.isbn,
    title: book.title,
    author: book.author,
    coverUrl: book.thumb,
    coverRevision: book.thumb ? `t${book.thumb.length}` : 'none',
    pageCount: book.pages > 0 ? book.pages : undefined,
    genres: genres.length ? genres : ['Ficção'],
    description: book.description,
    fallbackColor: book.cover?.bg,
    fallbackTextColor: book.cover?.fg,
    format: book.format,
    progress: book.pages > 0 ? Math.min(1, book.read / book.pages) : 0,
  };
}
