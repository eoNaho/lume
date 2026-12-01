export type DiscoverFeedMode = 'forYou' | 'newest' | 'topRated';

export interface RecommendedBook {
  /** Identificador estável (ex.: `ol:/works/OL82563W` ou `srv:<id>`). */
  id: string;
  source: 'openlibrary' | 'server';
  /** Chave da obra na Open Library (ex.: `/works/OL82563W`) para buscar sinopse sob demanda. */
  workKey?: string;
  /** ID no catálogo do servidor Lume quando `source === 'server'`. */
  serverLibraryId?: string;
  isbn?: string;
  title: string;
  author: string;
  genre: string;
  genreId: string;
  year?: number;
  pages?: number;
  rating?: number;
  description?: string;
  coverUrl?: string;
  coverHeaders?: Record<string, string>;
  /** Explicação editorial curta em PT-BR do motivo desta recomendação. */
  reason: string;
  /** Pontuação interna de relevância para ordenação. */
  score: number;
}

export interface TasteProfile {
  /** Gêneros canônicos ordenados por afinidade (do maior para o menor). */
  topGenres: Array<{ genreId: string; label: string; weight: number }>;
  /** Autores mais bem avaliados/lidos pelo usuário. */
  topAuthors: Array<{ author: string; weight: number }>;
  /** Média estimada de páginas dos livros do usuário. */
  preferredPages: number;
  /** ISBNs normalizados que o usuário já possui. */
  ownedIsbns: Set<string>;
  /** Assinaturas normalizadas (`titulo|autor` e `titulo`) para não recomendar duplicatas. */
  ownedTitleAuthors: Set<string>;
  ownedTitles: Set<string>;
  /** IDs e assinaturas de livros dispensados ("Não tenho interesse"). */
  dismissedIds: Set<string>;
  dismissedKeys: Set<string>;
  hasHistory: boolean;
}

export interface CuratedTopic {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  variant: 'light' | 'wine' | 'navy' | 'dark';
  /** Assunto/query usado na Open Library para buscar novos livros reais dessa curadoria. */
  subject: string;
  fallbackGenreId: string;
}
