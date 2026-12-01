/** Medidas e estilos do cartão editorial de citação (a imagem que se compartilha). Puro, testável em Node. */
import { ensureContrast } from '@/visual-engine/generators/palette';
import type { Material } from '@/visual-engine/types';

/** Largura lógica do cartão; a imagem final é gerada em 1080 px de largura a partir dela. */
export const CARD_W = 360;
export const CARD_H = 450;
export const CARD_STORY_H = 640;
export const CARD_EXPORT_W = 1080;

export type QuoteCardStyleId = 'paper' | 'dark' | 'cover' | 'minimal';
export type QuoteCardFormat = 'portrait' | 'story';

export interface QuoteCardPalette {
  bg: string;
  bgSecondary: string;
  fg: string;
  muted: string;
  accent: string;
  material: Material;
  isLight: boolean;
}

export const QUOTE_CARD_STYLES: readonly QuoteCardStyleId[] = ['paper', 'dark', 'cover', 'minimal'];

const MAX_CHARS = 420;

/** Altura lógica do cartão conforme o formato escolhido (4:5 retrato ou 9:16 Stories). */
export function quoteCardHeight(format: QuoteCardFormat): number {
  return format === 'story' ? CARD_STORY_H : CARD_H;
}

/** Corta no fim de uma palavra e põe reticências, para o texto nunca estourar o cartão. */
export function clipQuote(text: string, max = MAX_CHARS): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`;
}

/** Quanto mais curta a citação, maior a letra. */
export function quoteFontSize(length: number): number {
  if (length <= 90) return 30;
  if (length <= 180) return 25;
  if (length <= 300) return 21;
  return 18;
}

/**
 * Resolve cores, contraste AA e material Skia para cada estilo do cartão de citação.
 * Usa a cor dominante extraída da capa real quando disponível.
 */
export function resolveQuoteCardPalette(
  style: QuoteCardStyleId,
  opts: { dominant?: string; coverBg?: string; coverFg?: string; accent?: string } = {},
): QuoteCardPalette {
  const accent = opts.accent ?? '#B33B2E';
  const coverBase = opts.dominant ?? opts.coverBg ?? '#1F2C3B';

  if (style === 'paper') {
    const bg = '#EFEAE0';
    return {
      bg,
      bgSecondary: '#E3DACB',
      fg: ensureContrast('#1B1917', bg, 7).fg,
      muted: ensureContrast('#5C554C', bg, 4.5).fg,
      accent: ensureContrast(accent, bg, 3.5).fg,
      material: 'paper',
      isLight: true,
    };
  }

  if (style === 'dark') {
    const bg = '#151417';
    return {
      bg,
      bgSecondary: '#222026',
      fg: ensureContrast('#F2EDE4', bg, 7).fg,
      muted: ensureContrast('#A59E94', bg, 4.5).fg,
      accent: ensureContrast(accent, bg, 3.5).fg,
      material: 'fabric',
      isLight: false,
    };
  }

  if (style === 'minimal') {
    const bg = '#FAF8F4';
    return {
      bg,
      bgSecondary: '#F0ECE3',
      fg: ensureContrast('#161618', bg, 7).fg,
      muted: ensureContrast('#635E56', bg, 4.5).fg,
      accent: ensureContrast(coverBase, bg, 3.2).fg,
      material: 'paper',
      isLight: true,
    };
  }

  // 'cover': usa a cor dominante da capa real ajustando fundo/texto para garantir contraste AA
  const primary = ensureContrast(opts.coverFg ?? '#F4EFE6', coverBase, 5.2);
  const bg = primary.bg;
  const fg = primary.fg;
  const isLightCover = fg === '#161618' || fg === '#1B1917' || fg === '#111111' || fg === '#000000';
  const muted = ensureContrast(isLightCover ? '#3B3630' : '#D5CEC3', bg, 4.5).fg;
  return {
    bg,
    bgSecondary: bg,
    fg,
    muted,
    accent: fg,
    material: 'hardcover',
    isLight: isLightCover,
  };
}
