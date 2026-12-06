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

function decodeCp1252(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    const c = bytes[i];
    s += c >= 0x80 && c <= 0x9f ? CP1252[c - 0x80] : String.fromCharCode(c);
  }
  return s;
}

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
  return decodeCp1252(bytes);
}

/**
 * Codificação para ler um arquivo de texto POR PARTES (sem carregar tudo). Mesmo critério do `decodeText`:
 * BOM manda; sem BOM, uma amostra que não decodifica como UTF-8 significa Windows-1252.
 */
export type TextEncoding = 'utf8' | 'utf16le' | 'utf16be' | 'cp1252';

export interface TextStreamInfo {
  encoding: TextEncoding;
  /** Bytes a pular no começo (BOM). */
  skip: number;
  /** Bytes por caractere, só para estimar páginas sem ler o arquivo todo. */
  bytesPerChar: number;
}

/** Quantos bytes do começo formam um caractere completo (não corta no meio de um acento ou emoji). */
function completeUtf8(bytes: Uint8Array): number {
  for (let back = 1; back <= Math.min(4, bytes.length); back++) {
    const c = bytes[bytes.length - back];
    if ((c & 0xc0) === 0x80) continue; // byte de continuação: olha o anterior
    const needed = c < 0x80 ? 1 : c >= 0xc2 && c <= 0xdf ? 2 : c >= 0xe0 && c <= 0xef ? 3 : c >= 0xf0 && c <= 0xf4 ? 4 : 1;
    return needed <= back ? bytes.length : bytes.length - back;
  }
  return bytes.length;
}

/** `head` = primeiros bytes do arquivo (uns 64 KB bastam para saber se é UTF-8 ou 1252). */
export function detectTextStream(head: Uint8Array): TextStreamInfo {
  if (head[0] === 0xff && head[1] === 0xfe) return { encoding: 'utf16le', skip: 2, bytesPerChar: 2 };
  if (head[0] === 0xfe && head[1] === 0xff) return { encoding: 'utf16be', skip: 2, bytesPerChar: 2 };
  const skip = head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf ? 3 : 0;
  const body = head.subarray(skip);
  const complete = body.subarray(0, completeUtf8(body));
  return { encoding: decodeUtf8(complete) === null ? 'cp1252' : 'utf8', skip, bytesPerChar: 1 };
}

/**
 * Decodifica uma parte do arquivo. `rest` são os bytes que ficaram no meio de um caractere e devem entrar
 * no começo da parte seguinte.
 */
export function decodeTextBlock(encoding: TextEncoding, bytes: Uint8Array): { text: string; rest: Uint8Array } {
  if (encoding === 'utf16le' || encoding === 'utf16be') {
    let usable = bytes.length - (bytes.length % 2);
    const le = encoding === 'utf16le';
    if (usable >= 2) {
      const last = le ? bytes[usable - 2] | (bytes[usable - 1] << 8) : (bytes[usable - 2] << 8) | bytes[usable - 1];
      if (last >= 0xd800 && last <= 0xdbff) usable -= 2;
    }
    let s = '';
    for (let i = 0; i + 1 < usable; i += 2) {
      s += String.fromCharCode(le ? bytes[i] | (bytes[i + 1] << 8) : (bytes[i] << 8) | bytes[i + 1]);
    }
    return { text: s, rest: bytes.subarray(usable) };
  }
  if (encoding === 'cp1252') return { text: decodeCp1252(bytes), rest: new Uint8Array(0) };
  const usable = completeUtf8(bytes);
  const complete = bytes.subarray(0, usable);
  return { text: decodeUtf8(complete) ?? decodeCp1252(complete), rest: bytes.subarray(usable) };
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
