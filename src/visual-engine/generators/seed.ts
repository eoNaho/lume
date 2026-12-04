import { EDITORIAL_GENRES, GENRE_BY_ID, VISUAL_TOKENS, type GenreEditorialStyle } from '../tokens';
import { cassetteSize } from './cassette';
import type { Material, SpineSpec, VisualBook } from '../types';

/**
 * FNV-1a 32-bit determinístico (Spec v1.0, seção 04).
 * Garante a mesma aparência entre renders, reinícios e dispositivos.
 */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** PRNG determinístico LCG retornando valores em [0, 1). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Espessura visual (profundidade d em dp) baseada no número de páginas (Spec v1.0, seção 04).
 * Limites estritos: [4, 22] dp.
 */
export function thickness(pages = 280): number {
  const safe = Number.isFinite(pages) && pages > 0 ? pages : 280;
  return Math.min(22, Math.max(4, safe * 0.035));
}

const stripAccents = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const GENRE_ALIASES: Record<string, string> = {
  romance: 'romance',
  romances: 'romance',
  novela: 'romance',
  amor: 'romance',
  ficcao: 'ficcao',
  'ficcao cientifica': 'ficcao',
  'sci-fi': 'ficcao',
  scifi: 'ficcao',
  fantasia: 'ficcao',
  suspense: 'ficcao',
  thriller: 'ficcao',
  misterio: 'ficcao',
  fiction: 'ficcao',
  contos: 'ficcao',
  psicologia: 'psicologia',
  psychology: 'psicologia',
  mente: 'psicologia',
  neurociencia: 'psicologia',
  psicanalise: 'psicologia',
  design: 'design',
  arquitetura: 'design',
  arte: 'design',
  artes: 'design',
  tipografia: 'design',
  ux: 'design',
  'nao ficcao': 'nao-ficcao',
  'nao-ficcao': 'nao-ficcao',
  naoficcao: 'nao-ficcao',
  'non-fiction': 'nao-ficcao',
  nonfiction: 'nao-ficcao',
  historia: 'nao-ficcao',
  biografia: 'nao-ficcao',
  ensaio: 'nao-ficcao',
  ensaios: 'nao-ficcao',
  ciencia: 'nao-ficcao',
  filosofia: 'nao-ficcao',
  negocios: 'nao-ficcao',
  tecnologia: 'nao-ficcao',
  classicos: 'classicos',
  classico: 'classicos',
  classics: 'classicos',
  literatura: 'classicos',
  'literatura classica': 'classicos',
  poesia: 'poesia',
  poesias: 'poesia',
  poemas: 'poesia',
  poetry: 'poesia',
  verso: 'poesia',
};

/**
 * Normaliza qualquer nome de gênero (PT/EN, com ou sem acento) para um dos 7 ids canônicos
 * ou gera um slug limpo quando não mapeado.
 */
export function normalizeGenre(raw: string): string {
  const clean = stripAccents(raw).replace(/[_/]+/g, ' ').replace(/\s+/g, ' ');
  if (!clean) return 'ficcao';
  if (GENRE_ALIASES[clean]) return GENRE_ALIASES[clean];
  // Checa correspondência parcial para gêneros compostos (ex: "Romance histórico", "Poesia contemporânea")
  for (const [alias, id] of Object.entries(GENRE_ALIASES)) {
    if (clean.includes(alias)) return id;
  }
  return clean.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ficcao';
}

/** Resolve o estilo editorial de um gênero (mapeamento fixo ou derivação determinística). */
export function resolveGenreStyle(genre: string): GenreEditorialStyle {
  const id = normalizeGenre(genre);
  if (GENRE_BY_ID[id]) return GENRE_BY_ID[id];
  const idx = hash(`v1:genre-style:${id}`) % EDITORIAL_GENRES.length;
  const fallback = EDITORIAL_GENRES[idx];
  return {
    ...fallback,
    id,
    label: genre.trim() || fallback.label,
    stackedLabel: undefined,
  };
}

/**
 * Gera a especificação determinística de uma lombada de gênero a partir de `hash('v1:' + genreId)`.
 */
export function buildGenreSpineSpec(genreOrStyle: string | GenreEditorialStyle): SpineSpec {
  const style = typeof genreOrStyle === 'string' ? resolveGenreStyle(genreOrStyle) : genreOrStyle;
  const seed = hash(`v1:${style.id}`);
  const rand = rng(seed);
  // Pequena variação orgânica preservando os limites 40–54 × 110–138 dp
  const widthJitter = Math.round((rand() - 0.5) * 4);
  const heightJitter = Math.round((rand() - 0.5) * 8);
  const width = Math.min(
    VISUAL_TOKENS.metrics.spineMaxWidth,
    Math.max(VISUAL_TOKENS.metrics.spineMinWidth, style.baseWidth + widthJitter),
  );
  const height = Math.min(
    VISUAL_TOKENS.metrics.spineMaxHeight,
    Math.max(VISUAL_TOKENS.metrics.spineMinHeight, style.baseHeight + heightJitter),
  );
  return {
    id: `genre:${style.id}`,
    genreId: style.id,
    title: style.label,
    stackedLines: style.stackedLabel,
    color: style.color,
    textColor: style.textColor,
    accentColor: style.accentColor,
    width,
    height,
    material: style.material,
    bands: style.bands,
    seed,
  };
}

/** Lista fixa das 7 lombadas editoriais para "Explore por gênero". */
export function buildEditorialGenreSpines(): SpineSpec[] {
  return EDITORIAL_GENRES.map((g) => buildGenreSpineSpec(g));
}

const MATERIALS: readonly Material[] = ['paper', 'hardcover', 'leather', 'fabric'];

/**
 * Gera uma lombada determinística para um livro real (usado na Coleção e em prateleiras de lombadas).
 */
export function buildBookSpineSpec(book: VisualBook, options?: { minHeight?: number; maxHeight?: number }): SpineSpec {
  const seed = hash(`v1:book:${book.id}`);
  const rand = rng(seed);
  const genreStyle = resolveGenreStyle(book.genres[0] ?? 'ficcao');
  const minH = options?.minHeight ?? 186;
  const maxH = options?.maxHeight ?? 232;
  const height = Math.round(minH + rand() * (maxH - minH));
  const pages = book.pageCount ?? 260;
  const pageWidth = Math.round(32 + Math.min(18, Math.max(0, (pages - 100) * 0.03)));
  const width = Math.min(54, Math.max(34, pageWidth + Math.round((rand() - 0.5) * 4)));
  const color = book.fallbackColor ?? genreStyle.color;
  const textColor = book.fallbackTextColor ?? genreStyle.textColor;
  const material = MATERIALS[hash(`v1:mat:${book.id}`) % MATERIALS.length];
  const bandsList: readonly SpineSpec['bands'][] = ['none', 'minimal', 'double', 'classic'];
  const bands = bandsList[hash(`v1:bands:${book.id}`) % bandsList.length];

  if (book.format === 'audio') {
    const size = cassetteSize(minH, maxH, rand());
    return {
      id: book.id,
      genreId: genreStyle.id,
      title: book.title,
      color,
      textColor,
      accentColor: genreStyle.accentColor,
      ...size,
      material,
      seed,
      kind: 'cassette',
      progress: book.progress ?? 0,
    };
  }

  return {
    id: book.id,
    genreId: genreStyle.id,
    title: book.title,
    color,
    textColor,
    accentColor: genreStyle.accentColor,
    width,
    height,
    material,
    bands,
    seed,
  };
}
