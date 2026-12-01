import type { Material } from './types';

/**
 * Tokens editoriais do Lume Visual Engine (Spec v1.0, seção 02).
 * Cores de tela devem continuar usando `useTheme()`; estes tokens regem objetos físicos
 * (lombadas, papel, encadernação, prateleira, banners editoriais) e ritmo tipográfico.
 */
export const VISUAL_TOKENS = {
  colors: {
    background: '#101010',
    surface: '#1B1B1D',
    accent: '#C53227',
    cream: '#EAE3D7',
    creamWarm: '#E5DCCB',
    paperEdge: '#DDD4C3',
    paperShadow: '#B9AE9A',
    muted: '#A29B93',
    navy: '#172431',
    wine: '#431719',
    wineDeep: '#2A0F11',
    graphite: '#222427',
    crimson: '#B83025',
    terracotta: '#C43B2B',
    ink: '#171513',
    inkWarm: '#241F1C',
    shelfTop: '#323034',
    shelfFace: '#19181B',
    shelfShadow: '#070708',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  radius: {
    book: 5,
    bookSmall: 4,
    banner: 18,
    card: 16,
    shelf: 4,
    pill: 999,
  },
  metrics: {
    referenceWidth: 390,
    screenMargin: 16,
    bannerWidth: 358,
    bannerHeight: 228,
    bannerTextRatio: 0.54,
    spineMinWidth: 40,
    spineMaxWidth: 54,
    spineMinHeight: 110,
    spineMaxHeight: 138,
    shelfHeight: 10,
    minTouchTarget: 48,
  },
  typography: {
    bannerTitleMin: 30,
    bannerTitleMax: 38,
    bannerSummaryMin: 12,
    bannerSummaryMax: 14,
    spineTitleSize: 16,
  },
} as const;

export interface GenreEditorialStyle {
  id: string;
  label: string;
  /** Etiqueta em duas linhas quando a lombada é mais larga (ex: "Não\nFicção"). */
  stackedLabel?: [string, string];
  color: string;
  textColor: string;
  accentColor: string;
  material: Material;
  /** Largura editorial sugerida em dp (40–54 dp). */
  baseWidth: number;
  /** Altura editorial sugerida em dp (110–138 dp). */
  baseHeight: number;
  /** Frisos sutis de encadernação na lombada. */
  bands: 'none' | 'double' | 'classic' | 'minimal';
}

/**
 * Os 7 gêneros fixos da prateleira editorial (Spec v1.0, seções 04 e 05 + direção artística).
 */
export const EDITORIAL_GENRES: readonly GenreEditorialStyle[] = [
  {
    id: 'romance',
    label: 'Romance',
    color: '#EAE3D7',
    textColor: '#9D2820',
    accentColor: '#C53227',
    material: 'paper',
    baseWidth: 46,
    baseHeight: 128,
    bands: 'minimal',
  },
  {
    id: 'ficcao',
    label: 'Ficção',
    color: '#BC3226',
    textColor: '#EFE7DB',
    accentColor: '#EAE3D7',
    material: 'hardcover',
    baseWidth: 42,
    baseHeight: 118,
    bands: 'none',
  },
  {
    id: 'psicologia',
    label: 'Psicologia',
    color: '#192634',
    textColor: '#EAE3D7',
    accentColor: '#8FA7BF',
    material: 'fabric',
    baseWidth: 45,
    baseHeight: 136,
    bands: 'double',
  },
  {
    id: 'design',
    label: 'Design',
    color: '#232427',
    textColor: '#EAE3D7',
    accentColor: '#C53227',
    material: 'hardcover',
    baseWidth: 43,
    baseHeight: 120,
    bands: 'minimal',
  },
  {
    id: 'nao-ficcao',
    label: 'Não Ficção',
    stackedLabel: ['Não', 'Ficção'],
    color: '#E5DCCB',
    textColor: '#231F1C',
    accentColor: '#6D2420',
    material: 'paper',
    baseWidth: 52,
    baseHeight: 130,
    bands: 'none',
  },
  {
    id: 'classicos',
    label: 'Clássicos',
    color: '#4B181B',
    textColor: '#EDE5D9',
    accentColor: '#D6A66E',
    material: 'leather',
    baseWidth: 46,
    baseHeight: 134,
    bands: 'classic',
  },
  {
    id: 'poesia',
    label: 'Poesia',
    color: '#C23629',
    textColor: '#F1EAE0',
    accentColor: '#EAE3D7',
    material: 'fabric',
    baseWidth: 43,
    baseHeight: 122,
    bands: 'minimal',
  },
] as const;

export const GENRE_BY_ID: Record<string, GenreEditorialStyle> = Object.fromEntries(
  EDITORIAL_GENRES.map((g) => [g.id, g]),
);
