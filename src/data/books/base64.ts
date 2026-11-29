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
