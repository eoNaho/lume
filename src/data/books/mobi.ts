import { strToU8, zipSync, type Zippable } from 'fflate';
import { decodeText, decodeTextBlock } from './txt';

/**
 * MOBI/AZW/AZW3 → EPUB feito no aparelho (sem servidor), igual ao conversor do servidor.
 * AZW3/KF8 costuma carregar um EPUB embutido; o MOBI clássico vira um capítulo XHTML.
 * AZW3 com compressão Huff/cdic ainda não converte (o erro pede uma edição em EPUB).
 */

export class MobiError extends Error {
  constructor(
    readonly code: 'not_mobi' | 'unsupported' | 'empty',
    message: string,
  ) {
    super(message);
  }
}

/** Extensões que passam pelo conversor. */
export const MOBI_EXTS = ['mobi', 'azw', 'azw3', 'prc'] as const;

const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const latin1 = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, Math.min(to, b.length)));

export const looksLikeMobi = (head: Uint8Array) => {
  if (head.length < 78) return false;
  const type = latin1(head, 60, 68);
  return type.startsWith('BOOKMOBI') || type.startsWith('TEXtREAd');
};

/** Procura um EPUB (zip com mimetype) dentro do arquivo — comum em AZW3/KF8. */
export function embeddedEpub(data: Uint8Array): Uint8Array | null {
  const mime = 'application/epub+zip';
  for (let i = 0; i + 80 <= data.length; i++) {
    if (data[i] !== 0x50 || data[i + 1] !== 0x4b || data[i + 2] !== 0x03 || data[i + 3] !== 0x04) continue;
    if (!latin1(data, i + 30, i + 38).startsWith('mimetype')) continue;
    if (latin1(data, i + 38, i + 38 + mime.length + 4).includes(mime)) return data.subarray(i);
  }
  return null;
}

function concat(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function palmdoc(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < data.length) {
    const c = data[i++];
    if (c >= 1 && c <= 8) {
      for (let k = 0; k < c && i < data.length; k++) out.push(data[i++]);
    } else if (c < 128) {
      out.push(c);
    } else if (c >= 192) {
      out.push(32, c ^ 128);
    } else {
      if (i >= data.length) break;
      const n = (c << 8) | data[i++];
      const dist = (n >> 3) & 0x7ff;
      const len = (n & 7) + 3;
      if (dist === 0 || dist > out.length) continue;
      for (let k = 0; k < len; k++) out.push(out[out.length - dist]);
    }
  }
  return Uint8Array.from(out);
}

function htmlToXhtml(raw: string): string {
  let s = raw.replace(/\0/g, '').replace(/<mbp:[^>]+>/gi, '').replace(/<\/mbp:[^>]+>/gi, '');
  s = s.replace(/<guide[\s\S]*?<\/guide>/gi, '');
  if (!/<html/i.test(s)) s = `<html xmlns="http://www.w3.org/1999/xhtml"><body>${s}</body></html>`;
  s = s.replace(/&(?!#?\w+;)/g, '&amp;');
  return s;
}

export function wrapHtmlAsEpub(title: string, html: string): Uint8Array {
  const safe = title.replace(/[<>&]/g, '') || 'Livro';
  const files: Zippable = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(
      '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
    'OEBPS/content.opf': strToU8(
      `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="id" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">lume-mobi</dc:identifier><dc:title>${safe}</dc:title><dc:language>und</dc:language></metadata><manifest><item id="t" href="text.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="t"/></spine></package>`,
    ),
    'OEBPS/text.xhtml': strToU8(htmlToXhtml(html)),
  };
  return zipSync(files);
}

/** MOBI/AZW/AZW3 → EPUB. KF8 com EPUB embutido sai direto; MOBI clássico vira um capítulo XHTML. */
export function mobiToEpub(data: Uint8Array): Uint8Array {
  if (!looksLikeMobi(data.subarray(0, Math.min(78, data.length)))) throw new MobiError('not_mobi', 'O arquivo não é MOBI/AZW.');
  const embedded = embeddedEpub(data);
  if (embedded) return embedded;

  const recCount = u16(data, 76);
  if (recCount < 2 || 78 + recCount * 8 > data.length) throw new MobiError('empty', 'Este MOBI está incompleto.');
  const offsets: number[] = [];
  for (let i = 0; i < recCount; i++) offsets.push(u32(data, 78 + i * 8));
  const tableEnd = 78 + recCount * 8;
  if (offsets.some((offset, index) => offset < tableEnd || offset > data.length || (index > 0 && offset < offsets[index - 1]))) {
    throw new MobiError('empty', 'Este MOBI está incompleto ou corrompido.');
  }
  offsets.push(data.length);
  const first = data.subarray(offsets[0], offsets[1]);
  if (first.length < 16) throw new MobiError('empty', 'Este MOBI está incompleto.');
  const compression = u16(first, 0);
  const textRecords = u16(first, 8);
  const encryption = u16(first, 12);
  if (encryption !== 0) throw new MobiError('unsupported', 'Este MOBI é protegido e não pode ser convertido.');
  if (compression === 17480) {
    throw new MobiError('unsupported', 'Este AZW3 usa compressão que o Lume ainda não converte. Tente uma edição em EPUB.');
  }
  if (compression !== 1 && compression !== 2) throw new MobiError('unsupported', 'A compressão deste MOBI não é suportada.');
  if (textRecords === 0 || textRecords >= recCount) throw new MobiError('empty', 'Este MOBI está incompleto.');
  const parts: Uint8Array[] = [];
  const last = Math.min(textRecords, recCount - 1);
  for (let i = 1; i <= last; i++) {
    const chunk = data.subarray(offsets[i], offsets[i + 1] ?? data.length);
    parts.push(compression === 2 ? palmdoc(chunk) : chunk);
  }
  const bytes = concat(parts);
  const encoding = first.length >= 32 && latin1(first, 16, 20) === 'MOBI' ? u32(first, 28) : 65001;
  const text = encoding === 1252 ? decodeTextBlock('cp1252', bytes).text : decodeText(bytes);
  if (!text.trim()) throw new MobiError('empty', 'Este MOBI não tem texto para converter.');
  const title = latin1(data, 0, 32).replace(/\0/g, '').trim() || 'Livro';
  return wrapHtmlAsEpub(title, text);
}
