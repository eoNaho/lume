import { contrast, mix } from '@/theme/packs';
import { VISUAL_TOKENS } from '../tokens';
import type { EditorialPalette, Preset } from '../types';

const toHexByte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
const rgbToHex = (r: number, g: number, b: number) => `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  if (c.length !== 6) return [16, 16, 16];
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(h + 1 / 3) * 255),
    Math.round(hue2rgb(h) * 255),
    Math.round(hue2rgb(h - 1 / 3) * 255),
  ];
}

/** Controla saturação para respeitar a identidade editorial do Lume (zero neon). */
export function tameEditorialColor(hex: string, maxSat = 0.62, minLight = 0.14, maxLight = 0.58): string {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const clampedS = Math.min(s, maxSat);
  const clampedL = Math.max(minLight, Math.min(maxLight, l));
  const [nr, ng, nb] = hslToRgb(h, clampedS, clampedL);
  return rgbToHex(nr, ng, nb);
}

export const contrastRatio = contrast;

/**
 * Garante contraste WCAG mínimo (4.5:1 normal, 3.0:1 grande).
 * Se falhar, primeiro escolhe o melhor foreground (creme ou tinta), depois ajusta o fundo.
 */
export function ensureContrast(
  fg: string,
  bg: string,
  minRatio = 4.5,
): { fg: string; bg: string; ratio: number } {
  const initial = contrast(fg, bg);
  if (initial >= minRatio) return { fg, bg, ratio: initial };

  const lightCandidate = VISUAL_TOKENS.colors.cream;
  const darkCandidate = VISUAL_TOKENS.colors.ink;
  const bestFg = contrast(lightCandidate, bg) >= contrast(darkCandidate, bg) ? lightCandidate : darkCandidate;
  let currentBg = bg;
  let ratio = contrast(bestFg, currentBg);
  if (ratio >= minRatio) return { fg: bestFg, bg: currentBg, ratio };

  const targetExtreme = bestFg === lightCandidate ? '#09090A' : '#F4EFE5';
  for (let step = 1; step <= 8 && ratio < minRatio; step++) {
    currentBg = mix(bg, targetExtreme, step * 0.11);
    ratio = contrast(bestFg, currentBg);
  }
  return { fg: bestFg, bg: currentBg, ratio };
}

/**
 * Extrai cor dominante e acento de um buffer RGBA (ex.: miniatura 32×32 fora do caminho crítico).
 * Descarta tons extremos e transparências, agrupa em buckets e controla saturação.
 */
export function extractPaletteFromRgba(
  pixels: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): { dominant: string; accent: string } | null {
  if (!pixels.length || width <= 0 || height <= 0) return null;

  interface Bucket {
    r: number;
    g: number;
    b: number;
    count: number;
    satSum: number;
  }

  const buckets = new Map<number, Bucket>();
  const totalPixels = Math.min(width * height, Math.floor(pixels.length / 4));

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = pixels[idx];
    const g = pixels[idx + 1];
    const b = pixels[idx + 2];
    const a = pixels[idx + 3];
    if (a < 180) continue;

    const [, s, l] = rgbToHsl(r, g, b);
    // Descarta pretos quase puros e brancos estourados
    if (l < 0.08 || l > 0.92) continue;

    // Quantiza em 5 bits por canal (buckets de 16 níveis)
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const prev = buckets.get(key);
    if (prev) {
      prev.r += r;
      prev.g += g;
      prev.b += b;
      prev.count += 1;
      prev.satSum += s;
    } else {
      buckets.set(key, { r, g, b, count: 1, satSum: s });
    }
  }

  if (buckets.size === 0) return null;

  const list = Array.from(buckets.values());
  list.sort((a, b) => b.count - a.count);
  const dom = list[0];
  const dominantRaw = rgbToHex(dom.r / dom.count, dom.g / dom.count, dom.b / dom.count);

  // Escolhe acento com maior saturação equilibrada e distância tonal do dominante
  let bestAccent = dom;
  let bestScore = -1;
  for (const b of list.slice(0, 12)) {
    const avgSat = b.satSum / b.count;
    const hex = rgbToHex(b.r / b.count, b.g / b.count, b.b / b.count);
    const dist = contrast(hex, dominantRaw);
    const score = avgSat * 1.4 + Math.min(dist, 4) * 0.25 + Math.log2(b.count + 1) * 0.1;
    if (score > bestScore) {
      bestScore = score;
      bestAccent = b;
    }
  }

  const accentRaw = rgbToHex(
    bestAccent.r / bestAccent.count,
    bestAccent.g / bestAccent.count,
    bestAccent.b / bestAccent.count,
  );

  return {
    dominant: tameEditorialColor(dominantRaw, 0.52, 0.12, 0.34),
    accent: tameEditorialColor(accentRaw, 0.66, 0.28, 0.56),
  };
}

/** Constrói uma EditorialPalette validada por contraste WCAG 4.5:1 para qualquer preset. */
export function buildEditorialPalette(
  preset: Preset,
  override?: { dominant?: string; accent?: string },
): EditorialPalette {
  const c = VISUAL_TOKENS.colors;

  if (preset === 'arch') {
    const bg = c.cream;
    const archAccent = override?.accent ? tameEditorialColor(override.accent, 0.65, 0.26, 0.48) : c.accent;
    const textCheck = ensureContrast(c.ink, bg, 4.5);
    const mutedCheck = ensureContrast('#59524A', textCheck.bg, 4.5);
    const ctaCheck = ensureContrast(c.cream, c.ink, 4.5);
    return {
      bg: textCheck.bg,
      bgSecondary: '#DCD2C2',
      accent: archAccent,
      fg: textCheck.fg,
      muted: mutedCheck.fg,
      shadow: '#171110',
      ctaBg: ctaCheck.bg,
      ctaFg: ctaCheck.fg,
    };
  }

  const baseBg =
    preset === 'fabric'
      ? override?.dominant
        ? mix(override.dominant, c.wine, 0.55)
        : c.wine
      : preset === 'geometric'
        ? override?.dominant
          ? mix(override.dominant, '#131D28', 0.5)
          : '#131D28'
        : override?.dominant
          ? mix(override.dominant, '#16211B', 0.55)
          : '#16211B';

  const bgDeep = mix(baseBg, '#070607', 0.55);
  const textCheck = ensureContrast(c.cream, baseBg, 4.5);
  const mutedBase = mix(textCheck.fg, textCheck.bg, 0.28);
  const mutedCheck = ensureContrast(mutedBase, textCheck.bg, 4.5);
  const accent =
    preset === 'fabric'
      ? override?.accent
        ? mix(override.accent, c.accent, 0.6)
        : c.accent
      : preset === 'geometric'
        ? '#5C7792'
        : '#35483E';

  const ctaCheck = ensureContrast(c.ink, c.cream, 4.5);

  return {
    bg: textCheck.bg,
    bgSecondary: bgDeep,
    accent,
    fg: textCheck.fg,
    muted: mutedCheck.fg,
    shadow: '#050405',
    ctaBg: ctaCheck.bg,
    ctaFg: ctaCheck.fg,
  };
}
