const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 de bytes sem depender de Buffer/btoa (iguais em Node e Hermes). */
export function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const CH = 3 * 8192;
  for (let o = 0; o < bytes.length; o += CH) {
    const end = Math.min(bytes.length, o + CH);
    let s = '';
    let i = o;
    for (; i + 2 < end; i += 3) {
      const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      s += ABC[n >> 18] + ABC[(n >> 12) & 63] + ABC[(n >> 6) & 63] + ABC[n & 63];
    }
    if (i < end) {
      const rem = end - i;
      const n = (bytes[i] << 16) | ((rem === 2 ? bytes[i + 1] : 0) << 8);
      s += ABC[n >> 18] + ABC[(n >> 12) & 63] + (rem === 2 ? ABC[(n >> 6) & 63] : '=') + '=';
    }
    parts.push(s);
  }
  return parts.join('');
}

/** Tamanho padrão dos pedaços: múltiplo de 3, então os pedaços em base64 se emendam sem padding no meio. */
export const BASE64_CHUNK_BYTES = 3 * 256 * 1024;

/**
 * Base64 em pedaços, cedendo a vez entre eles (`yieldFn`) para a tela não congelar com arquivos grandes.
 * Juntar os pedaços dá exatamente `bytesToBase64(bytes)`. `isCancelled` interrompe no meio (devolve `null`).
 */
export async function base64Chunks(
  bytes: Uint8Array,
  opts: { chunkBytes?: number; yieldFn?: () => Promise<void>; isCancelled?: () => boolean } = {},
): Promise<string[] | null> {
  const size = opts.chunkBytes ?? BASE64_CHUNK_BYTES;
  if (size <= 0 || size % 3 !== 0) throw new Error('chunkBytes precisa ser múltiplo de 3');
  const out: string[] = [];
  for (let o = 0; o < bytes.length; o += size) {
    if (opts.isCancelled?.()) return null;
    out.push(bytesToBase64(bytes.subarray(o, Math.min(bytes.length, o + size))));
    if (opts.yieldFn && o + size < bytes.length) await opts.yieldFn();
  }
  return out;
}
