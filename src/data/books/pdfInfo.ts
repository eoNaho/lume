/**
 * Título, autor e número de páginas de um PDF, lidos do próprio arquivo sem abri-lo no pdf.js.
 * Só enxerga o que está em texto simples (o dicionário /Info e o /Count da árvore de páginas); PDFs que guardam
 * isso comprimido ficam sem metadados e o app cai no nome do arquivo, como antes.
 */

export interface PdfInfo {
  title?: string;
  author?: string;
  pages?: number;
}

const latin1 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return s;
};

const ESC: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };

/** `(texto com \) escapes \351)` → string. Cuida de escapes, octal e UTF-16 (com BOM FE FF). */
function decodeLiteral(body: string): string {
  let raw = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch !== '\\') {
      raw += ch;
      continue;
    }
    const n = body[++i];
    if (n === undefined) break;
    if (/[0-7]/.test(n)) {
      let oct = n;
      while (oct.length < 3 && /[0-7]/.test(body[i + 1] ?? '')) oct += body[++i];
      raw += String.fromCharCode(parseInt(oct, 8) & 0xff);
    } else if (n === '\n' || n === '\r') {
      if (n === '\r' && body[i + 1] === '\n') i++; // continuação de linha
    } else raw += ESC[n] ?? n;
  }
  return fromBytesString(raw);
}

function decodeHex(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  let raw = '';
  for (let i = 0; i < clean.length; i += 2) raw += String.fromCharCode(parseInt(clean.slice(i, i + 2).padEnd(2, '0'), 16));
  return fromBytesString(raw);
}

/** Bytes em "string latin1": UTF-16BE se começar com FE FF, senão PDFDocEncoding (≈ latin1). */
function fromBytesString(raw: string): string {
  if (raw.charCodeAt(0) === 0xfe && raw.charCodeAt(1) === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < raw.length; i += 2) out += String.fromCharCode((raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1));
    return out;
  }
  return raw;
}

/** Valor de uma chave do /Info: `/Title (…)` ou `/Title <…>`. */
function field(text: string, key: string): string | undefined {
  const m = new RegExp(`/${key}\\s*(\\((?:\\\\.|[^\\\\)])*\\)|<[0-9A-Fa-f\\s]*>)`).exec(text);
  if (!m) return undefined;
  const v = m[1];
  const out = (v.startsWith('(') ? decodeLiteral(v.slice(1, -1)) : decodeHex(v.slice(1, -1))).replace(/\s+/g, ' ').trim();
  return out || undefined;
}

/** Títulos que programas põem sozinhos e que não ajudam. */
const JUNK = /^(untitled|sem t[ií]tulo|microsoft word\b|.*\.(docx?|indd|tex|odt|pdf)$)/i;

/** Junta o começo e o fim do arquivo (onde ficam /Info e a árvore de páginas) e extrai o que achar. */
export function parsePdfInfo(head: Uint8Array, tail: Uint8Array): PdfInfo {
  const text = `${latin1(head)}\n${latin1(tail)}`;
  const title = field(text, 'Title');
  const author = field(text, 'Author');
  const counts = [...text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map((m) => Number(m[1] ?? m[2]));
  const pages = counts.length ? Math.max(...counts) : undefined;
  return {
    title: title && !JUNK.test(title) ? title : undefined,
    author,
    pages: pages && pages > 0 ? pages : undefined,
  };
}
