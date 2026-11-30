/**
 * Livros em texto puro (.txt). Puro: decodificação, parágrafos e estimativa de páginas, sem arquivo nem tela.
 */

/** Caracteres por "página" estimada, na mesma ordem de grandeza do que o EPUB usa. */
const CHARS_PER_PAGE = 1800;

export const estimateTxtPages = (chars: number) => Math.max(1, Math.ceil(chars / CHARS_PER_PAGE));

/** UTF-8 estrito: devolve `null` se houver uma sequência inválida (aí o arquivo é de outra codificação). */
function decodeUtf8(b: Uint8Array): string | null {
  let out = '';
  const parts: string[] = [];
  for (let i = 0; i < b.length; ) {
    const c = b[i];
    let cp: number;
    let n: number;
    if (c < 0x80) {
      cp = c;
      n = 0;
    } else if (c >= 0xc2 && c <= 0xdf) {
      cp = c & 0x1f;
      n = 1;
    } else if (c >= 0xe0 && c <= 0xef) {
      cp = c & 0x0f;
      n = 2;
    } else if (c >= 0xf0 && c <= 0xf4) {
      cp = c & 0x07;
      n = 3;
    } else return null;
    for (let k = 1; k <= n; k++) {
      const x = b[i + k];
      if (x === undefined || (x & 0xc0) !== 0x80) return null;
      cp = (cp << 6) | (x & 0x3f);
    }
    if ((n === 2 && cp < 0x800) || (n === 3 && (cp < 0x10000 || cp > 0x10ffff)) || (cp >= 0xd800 && cp <= 0xdfff)) return null;
    out += String.fromCodePoint(cp);
    i += n + 1;
    if (out.length > 8192) {
      parts.push(out);
      out = '';
    }
  }
  parts.push(out);
  return parts.join('');
}

// Windows-1252 difere do Latin-1 só em 0x80–0x9F (aspas curvas, travessão, euro...)
const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

/**
 * Texto do arquivo. UTF-8 (com ou sem BOM) ou UTF-16 com BOM; sem isso, Windows-1252, que é como a maioria
 * dos .txt antigos em português foi salva.
 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    let s = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) s += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
    return s;
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let s = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    return s;
  }
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  const utf8 = decodeUtf8(start ? bytes.subarray(start) : bytes);
  if (utf8 !== null) return utf8;
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    const c = bytes[i];
    s += c >= 0x80 && c <= 0x9f ? CP1252[c - 0x80] : String.fromCharCode(c);
  }
  return s;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Parágrafos em HTML. Textos "quebrados" em colunas fixas (Project Gutenberg, 70 colunas) têm as linhas
 * emendadas; textos com linhas curtas (poemas, listas) mantêm as quebras.
 */
export function textToHtml(text: string): string {
  const norm = text.replace(/\r\n?/g, '\n').replace(/\f/g, '\n\n');
  const lines = norm.split('\n').filter((l) => l.trim());
  const avg = lines.length ? lines.reduce((n, l) => n + l.length, 0) / lines.length : 0;
  const max = lines.reduce((m, l) => Math.max(m, l.length), 0);
  const wrapped = lines.length > 3 && avg >= 50 && max <= 110;

  return norm
    .split(/\n[ \t]*\n+/)
    .map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((p) => p.length)
    .map((p) => `<p>${(wrapped ? [p.join(' ')] : p).map(escapeHtml).join('<br>')}</p>`)
    .join('\n');
}
