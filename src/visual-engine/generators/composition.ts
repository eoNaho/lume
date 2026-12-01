import { ALL_PRESETS } from '../presets';
import type { BannerSpec, Preset, VisualBook } from '../types';
import { buildEditorialPalette } from './palette';
import { hash, normalizeGenre } from './seed';

/**
 * Seleciona um preset estável por ID e gênero do livro (Spec v1.0, seção 07).
 * Romances e clássicos puxam para `fabric`/`arch`; design e não-ficção puxam para `geometric`/`minimal`.
 */
export function resolveBannerPreset(book: VisualBook, preferred?: Preset): Preset {
  if (preferred && ALL_PRESETS.includes(preferred)) return preferred;
  const genre = normalizeGenre(book.genres[0] ?? 'ficcao');
  const h = hash(`v1:preset:${book.id}:${genre}`);

  switch (genre) {
    case 'romance':
      return h % 3 === 0 ? 'arch' : 'fabric';
    case 'classicos':
      return h % 2 === 0 ? 'fabric' : 'arch';
    case 'psicologia':
      return h % 2 === 0 ? 'geometric' : 'minimal';
    case 'design':
      return h % 2 === 0 ? 'minimal' : 'geometric';
    case 'poesia':
      return h % 2 === 0 ? 'arch' : 'fabric';
    default:
      return ALL_PRESETS[h % ALL_PRESETS.length];
  }
}

export interface ResolveBannerOptions {
  preset?: Preset;
  eyebrow?: string;
  ctaLabel?: string;
  extractedColors?: { dominant?: string; accent?: string };
}

/**
 * Resolve determinísticamente todos os parâmetros visuais de um EditorialBanner.
 */
export function resolveBannerSpec(book: VisualBook, options?: ResolveBannerOptions): BannerSpec {
  const seed = hash(`v1:banner:${book.id}`);
  const preset = resolveBannerPreset(book, options?.preset);
  const palette = buildEditorialPalette(preset, options?.extractedColors);
  const summary =
    book.description?.trim() ||
    `Uma edição de ${book.author}${book.genres[0] ? ` em ${book.genres[0]}` : ''}.`;

  return {
    book,
    eyebrow: options?.eyebrow ?? 'LEITURA EM DESTAQUE',
    summary,
    ctaLabel: options?.ctaLabel ?? 'Conhecer livro →',
    preset,
    palette,
    seed,
  };
}
