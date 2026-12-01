import { useEffect, useState } from 'react';
import { AlphaType, ColorType, Skia, type SkImage } from '@shopify/react-native-skia';
import { paletteCache } from '../cache/assetCache';
import { extractPaletteFromRgba } from './palette';
import { useSkiaCoverImage } from './useCoverImage';

const SAMPLE_SIZE = 32;

/**
 * Faz downsample de uma `SkImage` real para 32×32 em superfície offscreen e extrai
 * cor dominante + acento (Spec v1.0, seção 04).
 */
export function extractPaletteFromSkImage(image: SkImage): { dominant: string; accent: string } | null {
  try {
    const surface = Skia.Surface.MakeOffscreen(SAMPLE_SIZE, SAMPLE_SIZE);
    if (!surface) return null;
    const canvas = surface.getCanvas();
    const paint = Skia.Paint();
    const src = Skia.XYWHRect(0, 0, image.width(), image.height());
    const dst = Skia.XYWHRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    canvas.drawImageRect(image, src, dst, paint);
    const snapshot = surface.makeImageSnapshot();
    const raw = snapshot.readPixels(0, 0, {
      width: SAMPLE_SIZE,
      height: SAMPLE_SIZE,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    });
    if (!raw || raw instanceof Float32Array) return null;
    return extractPaletteFromRgba(raw, SAMPLE_SIZE, SAMPLE_SIZE);
  } catch {
    return null;
  }
}

/**
 * Hook não bloqueante que extrai e guarda em cache LRU a paleta de uma capa real quando ela existe.
 */
export function useExtractedCoverPalette(
  bookId: string,
  coverUrl?: string,
  coverRevision?: string,
  coverHeaders?: Record<string, string>,
): { dominant: string; accent: string } | undefined {
  const cacheKey = coverUrl ? `pal|${bookId}|${coverRevision ?? coverUrl.length}` : null;
  const cached = cacheKey ? paletteCache.get(cacheKey) : undefined;
  const image = useSkiaCoverImage(coverUrl && !cached ? coverUrl : undefined, coverHeaders);
  const [extracted, setExtracted] = useState<{ dominant: string; accent: string } | undefined>(cached);

  useEffect(() => {
    if (cached) {
      setExtracted(cached);
      return;
    }
    if (!image || !cacheKey) return;
    let cancelled = false;
    // Agenda fora do frame imediato de render para não bloquear transição/layout
    const timer = setTimeout(() => {
      if (cancelled) return;
      const result = extractPaletteFromSkImage(image);
      if (result && !cancelled) {
        paletteCache.set(cacheKey, result, 128, bookId);
        setExtracted(result);
      }
    }, 16);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [image, cacheKey, cached, bookId]);

  return extracted;
}
