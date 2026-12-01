import { useEffect, useMemo, useState } from 'react';
import { Skia, type SkImage } from '@shopify/react-native-skia';
import { LruAssetCache } from '../cache/assetCache';

/** Cache em memória (16 MB) de `SkImage` já decodificadas para evitar re-decode no scroll. */
const decodedCoverCache = new LruAssetCache<SkImage>(16 * 1024 * 1024);

const DATA_URI_RE = /^data:image\/[^;]+;base64,(.+)$/i;

/**
 * Decodifica uma data URI base64 (formato exato de `Book.thumb` no Lume) diretamente em `SkImage`.
 * Evita `Skia.Data.fromURI`, que falha ou engasga com `data:` URIs no Android.
 */
export function decodeDataUriToSkImage(uri: string): SkImage | null {
  const cached = decodedCoverCache.get(uri);
  if (cached) return cached;
  const match = DATA_URI_RE.exec(uri.trim());
  if (!match) return null;
  try {
    const rawBase64 = match[1].replace(/\s+/g, '');
    const data = Skia.Data.fromBase64(rawBase64);
    const img = Skia.Image.MakeImageFromEncoded(data);
    if (img) {
      const bytes = Math.max(1024, img.width() * img.height() * 4);
      decodedCoverCache.set(uri, img, bytes);
    }
    return img;
  } catch {
    return null;
  }
}

/**
 * Carrega uma capa real para renderização no Skia suportando:
 * 1. `data:image/...;base64,...` (síncrono, imediato — `Book.thumb` do Lume)
 * 2. URLs remotas com headers de autenticação (catálogo do servidor `/v1/library/:id/cover`)
 * 3. URLs públicas (`https://...`) e caminhos locais (`file://...`)
 */
export function useSkiaCoverImage(
  coverUrl?: string,
  coverHeaders?: Record<string, string>,
): SkImage | null {
  const isDataUri = Boolean(coverUrl && DATA_URI_RE.test(coverUrl.trim()));
  const cacheKey = useMemo(() => {
    if (!coverUrl) return null;
    if (isDataUri) return coverUrl;
    const auth = coverHeaders?.Authorization ? `|${coverHeaders.Authorization.slice(-8)}` : '';
    return `${coverUrl}${auth}`;
  }, [coverUrl, isDataUri, coverHeaders?.Authorization]);

  // Caminho rápido e síncrono para `Book.thumb` (data URI) ou hit no cache LRU
  const immediate = useMemo<SkImage | null>(() => {
    if (!coverUrl || !cacheKey) return null;
    const hit = decodedCoverCache.get(cacheKey);
    if (hit) return hit;
    if (isDataUri) return decodeDataUriToSkImage(coverUrl);
    return null;
  }, [coverUrl, cacheKey, isDataUri]);

  const [asyncImage, setAsyncImage] = useState<SkImage | null>(null);

  useEffect(() => {
    if (!coverUrl || !cacheKey || immediate) {
      setAsyncImage(null);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      try {
        let img: SkImage | null = null;
        if (coverHeaders || /^https?:\/\//i.test(coverUrl!)) {
          const res = await fetch(coverUrl!, {
            headers: coverHeaders,
            signal: controller.signal,
          });
          if (!res.ok) return;
          const buf = await res.arrayBuffer();
          if (cancelled || !buf.byteLength) return;
          const skData = Skia.Data.fromBytes(new Uint8Array(buf));
          img = Skia.Image.MakeImageFromEncoded(skData);
        } else {
          const skData = await Skia.Data.fromURI(coverUrl!);
          if (cancelled) return;
          img = Skia.Image.MakeImageFromEncoded(skData);
        }

        if (img && !cancelled) {
          const bytes = Math.max(1024, img.width() * img.height() * 4);
          decodedCoverCache.set(cacheKey!, img, bytes);
          setAsyncImage(img);
        }
      } catch {
        // Silencioso: mantém fallback tipográfico sem quebrar layout
      }
    }

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [coverUrl, cacheKey, immediate, coverHeaders]);

  return immediate ?? asyncImage;
}

export function clearCoverImageCache(): void {
  decodedCoverCache.clear();
}
