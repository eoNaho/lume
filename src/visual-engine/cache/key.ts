import type { EditorialPalette, Preset } from '../types';

export interface VisualCacheKeyInput {
  bookId: string;
  coverRevision?: string;
  preset: Preset;
  palette: Pick<EditorialPalette, 'bg' | 'accent' | 'fg'>;
  width: number;
  height: number;
  pixelRatio: number;
  theme: string;
}

/**
 * Chave canônica de cache procedural (Spec v1.0, seção 10):
 * `visual-v1|bookId|coverRevision|preset|palette|width|height|pixelRatio|theme`
 */
export function buildVisualCacheKey(input: VisualCacheKeyInput): string {
  const rev = input.coverRevision?.trim() || 'none';
  const pal = `${input.palette.bg}_${input.palette.accent}_${input.palette.fg}`.toUpperCase();
  const w = Math.round(input.width);
  const h = Math.round(input.height);
  const dpr = Math.round(input.pixelRatio * 100) / 100;
  return `visual-v1|${input.bookId}|${rev}|${input.preset}|${pal}|${w}|${h}|${dpr}|${input.theme}`;
}

/** Estimativa RGBA em bytes: largura física × altura física × 4 bytes (Spec seção 10). */
export function estimateRgbaBytes(width: number, height: number, pixelRatio = 1): number {
  const pw = Math.max(1, Math.round(width * pixelRatio));
  const ph = Math.max(1, Math.round(height * pixelRatio));
  return pw * ph * 4;
}
