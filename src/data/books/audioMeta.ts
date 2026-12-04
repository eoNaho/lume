import type { ByteSource } from './zip';

/**
 * Metadados de audiolivro lidos das tags do arquivo, sem carregar o áudio: só os cabeçalhos são lidos.
 *  - MP4 / M4B / M4A: duração (mvhd), título, autor, álbum e capa (ilst) e capítulos Nero (chpl).
 *  - MP3: ID3v2.3/2.4: título, autor, álbum, capa (APIC) e capítulos (CHAP).
 * Puro: recebe um ByteSource; testado em Node.
 */

export interface AudioMeta {
  title?: string;
  author?: string;
  album?: string;
  /** Duração em segundos, quando o arquivo informa (MP4). */
  duration?: number;
  cover?: { mime: string; bytes: Uint8Array };
  /** Capítulos em segundos desde o início do arquivo. */
  chapters: { title: string; start: number }[];
}

const MAX_BOX_READ = 4 * 1024 * 1024; // caixa de metadado maior que isso é ignorada (não é tag de verdade)
const MAX_ID3 = 16 * 1024 * 1024;

const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const u64 = (b: Uint8Array, o: number) => u32(b, o) * 2 ** 32 + u32(b, o + 4);
const fourcc = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

const utf8 = (b: Uint8Array) => {
  try {
    return new TextDecoder('utf-8').decode(b);
  } catch {
    return latin1(b);
  }
};
const latin1 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return s;
};
const utf16 = (b: Uint8Array, bigEndian: boolean) => {
  let s = '';
  for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(bigEndian ? (b[i] << 8) | b[i + 1] : b[i] | (b[i + 1] << 8));
  return s;
};
const clean = (s: string) => s.replace(/\u0000+$/g, '').replace(/[\u0000-\u001f]/g, ' ').trim() || undefined;

// ---------------------------------------------------------------- MP4

interface Box {
  type: string;
  /** Início do conteúdo (depois do cabeçalho). */
  start: number;
  end: number;
}

/** Filhos diretos entre `start` e `end`, lendo só os cabeçalhos. */
async function boxes(src: ByteSource, start: number, end: number): Promise<Box[]> {
  const out: Box[] = [];
  let at = start;
  while (at + 8 <= end && out.length < 4096) {
    const h = await src.read(at, 16);
    if (h.length < 8) break;
    let size = u32(h, 0);
    const type = fourcc(h, 4);
    let header = 8;
    if (size === 1) {
      if (h.length < 16) break;
      size = u64(h, 8);
      header = 16;
    } else if (size === 0) size = end - at;
    if (size < header || at + size > end) break;
    out.push({ type, start: at + header, end: at + size });
    at += size;
  }
  return out;
}

const child = (list: Box[], type: string) => list.find((b) => b.type === type);

async function readBox(src: ByteSource, box: Box): Promise<Uint8Array | null> {
  const len = box.end - box.start;
  return len <= MAX_BOX_READ ? src.read(box.start, len) : null;
}

/** Valor de um item do ilst: a caixa "data" de dentro (tipo + locale + conteúdo). */
async function ilstData(src: ByteSource, item: Box): Promise<{ type: number; bytes: Uint8Array } | null> {
  const data = child(await boxes(src, item.start, item.end), 'data');
  if (!data) return null;
  const raw = await readBox(src, data);
  if (!raw || raw.length < 8) return null;
  return { type: u32(raw, 0) & 0xffffff, bytes: raw.subarray(8) };
}

function parseChpl(b: Uint8Array): { title: string; start: number }[] {
  if (b.length < 5) return [];
  const version = b[0];
  let o = 4 + (version ? 4 : 0);
  const count = b[o++];
  const out: { title: string; start: number }[] = [];
  for (let i = 0; i < count && o + 9 <= b.length; i++) {
    const start = u64(b, o) / 10_000_000; // unidades de 100 ns
    const len = b[o + 8];
    o += 9;
    const title = clean(utf8(b.subarray(o, o + len))) ?? `Capítulo ${i + 1}`;
    o += len;
    out.push({ title, start: Math.round(start * 1000) / 1000 });
  }
  return out;
}

async function readMp4(src: ByteSource): Promise<AudioMeta> {
  const meta: AudioMeta = { chapters: [] };
  const moov = child(await boxes(src, 0, src.size), 'moov');
  if (!moov) return meta;
  const inMoov = await boxes(src, moov.start, moov.end);

  const mvhd = child(inMoov, 'mvhd');
  if (mvhd) {
    const b = await src.read(mvhd.start, 32);
    const v1 = b[0] === 1;
    const timescale = v1 ? u32(b, 20) : u32(b, 12);
    const duration = v1 ? u64(b, 24) : u32(b, 16);
    if (timescale > 0 && duration > 0) meta.duration = duration / timescale;
  }

  const udta = child(inMoov, 'udta');
  if (!udta) return meta;
  const inUdta = await boxes(src, udta.start, udta.end);

  const chpl = child(inUdta, 'chpl');
  const chplBytes = chpl ? await readBox(src, chpl) : null;
  if (chplBytes) meta.chapters = parseChpl(chplBytes);

  const metaBox = child(inUdta, 'meta');
  if (!metaBox) return meta;
  // "meta" é FullBox: 4 bytes de versão/flags antes dos filhos
  const ilst = child(await boxes(src, metaBox.start + 4, metaBox.end), 'ilst');
  if (!ilst) return meta;
  const text: Record<string, string | undefined> = {};
  for (const item of await boxes(src, ilst.start, ilst.end)) {
    const key = item.type;
    if (!['©nam', '©ART', 'aART', '©alb', 'covr', '©wrt'].includes(key)) continue;
    const v = await ilstData(src, item);
    if (!v) continue;
    if (key === 'covr') {
      if (v.bytes.length > 0) meta.cover = { mime: v.type === 14 ? 'image/png' : 'image/jpeg', bytes: v.bytes };
    } else text[key] = clean(utf8(v.bytes));
  }
  meta.title = text['©nam'];
  // artista; senão artista do álbum; senão compositor (alguns audiolivros põem o autor ali)
  meta.author = text['©ART'] ?? text.aART ?? text['©wrt'];
  meta.album = text['©alb'];
  return meta;
}

// ---------------------------------------------------------------- ID3

const syncsafe = (b: Uint8Array, o: number) => ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);

function decodeText(enc: number, b: Uint8Array): string {
  if (enc === 1) {
    if (b[0] === 0xff && b[1] === 0xfe) return utf16(b.subarray(2), false);
    if (b[0] === 0xfe && b[1] === 0xff) return utf16(b.subarray(2), true);
    return utf16(b, false);
  }
  if (enc === 2) return utf16(b, true);
  if (enc === 3) return utf8(b);
  return latin1(b);
}

/** Fim de uma string terminada em zero no encoding dado (um zero, ou dois alinhados para UTF-16). */
function terminator(b: Uint8Array, from: number, enc: number): number {
  if (enc === 1 || enc === 2) {
    for (let i = from; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i;
    return b.length;
  }
  const i = b.indexOf(0, from);
  return i < 0 ? b.length : i;
}

interface Frame {
  id: string;
  data: Uint8Array;
}

function frames(b: Uint8Array, major: number): Frame[] {
  const out: Frame[] = [];
  let o = 0;
  while (o + 10 <= b.length) {
    const id = fourcc(b, o);
    if (!/^[A-Z0-9]{4}$/.test(id)) break; // padding
    const size = major === 4 ? syncsafe(b, o + 4) : u32(b, o + 4);
    if (size <= 0 || o + 10 + size > b.length) break;
    out.push({ id, data: b.subarray(o + 10, o + 10 + size) });
    o += 10 + size;
  }
  return out;
}

const textFrame = (data: Uint8Array) => clean(decodeText(data[0], data.subarray(1)));

async function readId3(src: ByteSource): Promise<AudioMeta> {
  const meta: AudioMeta = { chapters: [] };
  const h = await src.read(0, 10);
  if (h.length < 10 || latin1(h.subarray(0, 3)) !== 'ID3') return meta;
  const major = h[3];
  if (major !== 3 && major !== 4) return meta;
  const size = syncsafe(h, 6);
  if (size <= 0 || size > MAX_ID3) return meta;
  let body = await src.read(10, size);
  // cabeçalho estendido: pula
  if (h[5] & 0x40 && body.length >= 4) body = body.subarray(major === 4 ? syncsafe(body, 0) : u32(body, 0) + 4);

  const chapters: { title: string; start: number }[] = [];
  for (const f of frames(body, major)) {
    if (f.id === 'TIT2') meta.title = textFrame(f.data);
    else if (f.id === 'TPE1') meta.author = textFrame(f.data) ?? meta.author;
    else if (f.id === 'TPE2' && !meta.author) meta.author = textFrame(f.data);
    else if (f.id === 'TALB') meta.album = textFrame(f.data);
    else if (f.id === 'APIC' && !meta.cover) {
      const enc = f.data[0];
      const mimeEnd = f.data.indexOf(0, 1);
      if (mimeEnd < 0) continue;
      const mime = latin1(f.data.subarray(1, mimeEnd)).toLowerCase();
      const descEnd = terminator(f.data, mimeEnd + 2, enc);
      const bytes = f.data.subarray(descEnd + (enc === 1 || enc === 2 ? 2 : 1));
      if (bytes.length > 0) meta.cover = { mime: mime.includes('png') ? 'image/png' : 'image/jpeg', bytes };
    } else if (f.id === 'CHAP') {
      const idEnd = f.data.indexOf(0);
      if (idEnd < 0 || idEnd + 17 > f.data.length) continue;
      const startMs = u32(f.data, idEnd + 1);
      const sub = frames(f.data.subarray(idEnd + 17), major).find((x) => x.id === 'TIT2');
      chapters.push({ title: (sub && textFrame(sub.data)) ?? `Capítulo ${chapters.length + 1}`, start: startMs / 1000 });
    }
  }
  meta.chapters = chapters.sort((a, b) => a.start - b.start);
  return meta;
}

// ----------------------------------------------------------------

export const MP4_AUDIO_EXTS = new Set(['m4b', 'm4a', 'mp4', 'aac']);

/** Lê o que der; nunca lança (arquivo estranho = metadados vazios). */
export async function readAudioMeta(src: ByteSource, ext: string): Promise<AudioMeta> {
  try {
    const head = await src.read(0, 12);
    if (head.length >= 8 && fourcc(head, 4) === 'ftyp') return await readMp4(src);
    if (latin1(head.subarray(0, 3)) === 'ID3') return await readId3(src);
    if (MP4_AUDIO_EXTS.has(ext)) return await readMp4(src);
  } catch {
    /* tag quebrada: segue sem metadados */
  }
  return { chapters: [] };
}
