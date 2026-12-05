import { strToU8, zipSync, type Zippable } from 'fflate';

export class MobiError extends Error {
  constructor(
    readonly code: 'not_mobi' | 'unsupported' | 'empty',
    message: string,
  ) {
    super(message);
  }
}

const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

export const looksLikeMobi = (head: Uint8Array) => {
  if (head.length < 78) return false;
  const type = String.fromCharCode(...head.subarray(60, 68));
  return type.startsWith('BOOKMOBI') || type.startsWith('TEXtREAd');
};

/** Procura um EPUB (zip com mimetype) dentro do arquivo — comum em AZW3/KF8. */
export function embeddedEpub(data: Uint8Array): Uint8Array | null {
  const sig = [0x50, 0x4b, 0x03, 0x04];
  for (let i = 0; i + 80 < data.length; i++) {
    if (sig.every((b, k) => data[i + k] === b)) {
      const name = String.fromCharCode(...data.subarray(i + 30, i + 38));
      if (name.startsWith('mimetype')) {
        const mime = String.fromCharCode(...data.subarray(i + 38, i + 80));
        if (mime.includes('application/epub+zip')) return data.subarray(i);
      }
    }
  }
  return null;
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
  offsets.push(data.length);
  const first = data.subarray(offsets[0], offsets[1]);
  if (first.length < 16) throw new MobiError('empty', 'Este MOBI está incompleto.');
  const compression = u16(first, 0);
  const textRecords = u16(first, 8);
  if (compression === 17480) {
    throw new MobiError('unsupported', 'Este AZW3 usa compressão que o Lume ainda não converte. Tente uma edição em EPUB.');
  }
  const parts: Uint8Array[] = [];
  const last = Math.min(textRecords, recCount - 1);
  for (let i = 1; i <= last; i++) {
    const chunk = data.subarray(offsets[i], offsets[i + 1] ?? data.length);
    parts.push(compression === 2 ? palmdoc(chunk) : chunk);
  }
  const text = new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(parts.map((p) => Buffer.from(p))));
  if (!text.trim()) throw new MobiError('empty', 'Este MOBI não tem texto para converter.');
  const title = String.fromCharCode(...data.subarray(0, 32)).replace(/\0/g, '').trim() || 'Livro';
  return wrapHtmlAsEpub(title, text);
}
