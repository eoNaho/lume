import type { ByteSource } from './zip';

/**
 * Metadados de audiolivro lidos das tags do arquivo, sem carregar o áudio: só os cabeçalhos são lidos.
 *  - MP4 / M4B / M4A: duração (mvhd), tags do ilst e capítulos (trilha de texto do QuickTime ou Nero chpl).
 *  - MP3: ID3v2.3/2.4: tags, capa (APIC) e capítulos (CHAP).
 * Narrador, série, ano, idioma e sinopse seguem as convenções do Audible/AAXClean (©nrt), do Audiobookshelf
 * (compositor = narrador; SERIES/SERIES-PART livres) e do iTunes (movimento = série).
 * Puro: recebe um ByteSource; testado em Node.
 */

export interface AudioMeta {
  title?: string;
  author?: string;
  album?: string;
  narrator?: string;
  series?: string;
  seriesIndex?: number;
  /** Ano de publicação. */
  year?: number;
  /** Idioma como veio na tag ("por", "pt-BR"...). */
  language?: string;
  description?: string;
  genre?: string;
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
  for (let i = 0; i + 1 < b.length; i += 2)
    s += String.fromCharCode(bigEndian ? (b[i] << 8) | b[i + 1] : b[i] | (b[i + 1] << 8));
  return s;
};
const clean = (s: string) =>
  s
    .replace(/\u0000+$/g, '')
    .replace(/[\u0000-\u001f]/g, ' ')
    .trim() || undefined;

/** Ano de "2005", "2005-03-01T00:00:00Z"... */
const yearOf = (s?: string) => {
  const y = Number(s?.match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1]);
  return y || undefined;
};
/** Número da série: "3", "3.5", "3,5", "Livro 3" → 3. */
const indexOf = (s?: string) => {
  const n = Number(s?.replace(',', '.').match(/\d+(\.\d+)?/)?.[0]);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
/** Descrição sem marcação HTML (o Audible manda <p>, <b>...). */
const plainText = (s?: string) =>
  s
    ?.replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() || undefined;

/** Monta os campos extras a partir das tags já lidas (chaves em minúsculas para as livres). */
function extras(
  meta: AudioMeta,
  t: {
    narrator?: string;
    series?: string;
    index?: string;
    year?: string;
    language?: string;
    description?: string;
    genre?: string;
  },
) {
  meta.narrator = t.narrator;
  meta.series = t.series;
  meta.seriesIndex = t.series ? indexOf(t.index) : undefined;
  meta.year = yearOf(t.year);
  meta.language = t.language;
  meta.description = plainText(t.description);
  meta.genre = t.genre;
  for (const k of Object.keys(meta) as (keyof AudioMeta)[]) if (meta[k] === undefined) delete meta[k];
}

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

const MAX_CHAPTERS = 2000;

/** Desce por um caminho de caixas ("mdia", "minf", "stbl"...) a partir dos filhos dados. */
async function path(src: ByteSource, list: Box[], ...types: string[]): Promise<Box | undefined> {
  let cur: Box | undefined;
  let here = list;
  for (const t of types) {
    cur = child(here, t);
    if (!cur) return undefined;
    here = await boxes(src, cur.start, cur.end);
  }
  return cur;
}

/**
 * Capítulos do QuickTime: a trilha de áudio aponta (tref → chap) para uma trilha de texto; cada amostra dela é
 * o título de um capítulo (2 bytes de tamanho + texto), e o começo vem somando as durações da tabela stts.
 */
async function quickTimeChapters(src: ByteSource, inMoov: Box[]): Promise<{ title: string; start: number }[]> {
  const traks = inMoov.filter((b) => b.type === 'trak');
  const ids = new Set<number>();
  for (const trak of traks) {
    const chap = await path(src, await boxes(src, trak.start, trak.end), 'tref', 'chap');
    if (!chap) continue;
    const b = await src.read(chap.start, Math.min(64, chap.end - chap.start));
    for (let o = 0; o + 4 <= b.length; o += 4) ids.add(u32(b, o));
  }
  if (!ids.size) return [];

  for (const trak of traks) {
    const kids = await boxes(src, trak.start, trak.end);
    const tkhd = child(kids, 'tkhd');
    if (!tkhd) continue;
    const th = await src.read(tkhd.start, 24);
    if (!ids.has(th[0] === 1 ? u32(th, 20) : u32(th, 12))) continue;

    const mdia = child(kids, 'mdia');
    if (!mdia) continue;
    const inMdia = await boxes(src, mdia.start, mdia.end);
    const mdhd = child(inMdia, 'mdhd');
    if (!mdhd) continue;
    const mh = await src.read(mdhd.start, 24);
    const timescale = mh[0] === 1 ? u32(mh, 20) : u32(mh, 12);
    if (!timescale) continue;
    const stbl = await path(src, inMdia, 'minf', 'stbl');
    if (!stbl) continue;
    const inStbl = await boxes(src, stbl.start, stbl.end);
    const read = async (t: string) => {
      const box = child(inStbl, t);
      return box ? readBox(src, box) : null;
    };
    const [stts, stsz, stsc, stco, co64] = await Promise.all([
      read('stts'),
      read('stsz'),
      read('stsc'),
      read('stco'),
      read('co64'),
    ]);
    if (!stts || !stsz || !stsc || !(stco || co64)) continue;

    // começo de cada amostra
    const starts: number[] = [];
    let t = 0;
    for (let i = 0, n = u32(stts, 4); i < n && starts.length < MAX_CHAPTERS; i++) {
      const count = u32(stts, 8 + i * 8);
      const delta = u32(stts, 12 + i * 8);
      for (let k = 0; k < count && starts.length < MAX_CHAPTERS; k++) {
        starts.push(t / timescale);
        t += delta;
      }
    }
    // tamanho de cada amostra
    const fixed = u32(stsz, 4);
    const total = Math.min(u32(stsz, 8), starts.length);
    const sizeOf = (i: number) => fixed || u32(stsz, 12 + i * 4);
    // onde cada pedaço (chunk) começa no arquivo
    const chunks: number[] = [];
    if (co64) for (let i = 0, n = u32(co64, 4); i < n; i++) chunks.push(u64(co64, 8 + i * 8));
    else if (stco) for (let i = 0, n = u32(stco, 4); i < n; i++) chunks.push(u32(stco, 8 + i * 4));
    // quantas amostras em cada pedaço (stsc vem em faixas: a partir do pedaço X, Y amostras por pedaço)
    const runs: { first: number; per: number }[] = [];
    for (let i = 0, n = u32(stsc, 4); i < n; i++)
      runs.push({ first: u32(stsc, 8 + i * 12), per: u32(stsc, 12 + i * 12) });

    const out: { title: string; start: number }[] = [];
    let sample = 0;
    for (let c = 0; c < chunks.length && sample < total; c++) {
      const run = [...runs].reverse().find((r) => r.first <= c + 1);
      let at = chunks[c];
      for (let k = 0; k < (run?.per ?? 1) && sample < total; k++, sample++) {
        const size = sizeOf(sample);
        const body = size >= 2 ? await src.read(at, Math.min(size, 1024)) : new Uint8Array();
        at += size;
        const len = body.length >= 2 ? (body[0] << 8) | body[1] : 0;
        const raw = body.subarray(2, 2 + len);
        const text = raw[0] === 0xfe && raw[1] === 0xff ? utf16(raw.subarray(2), true) : utf8(raw);
        out.push({
          title: clean(text) ?? `Capítulo ${out.length + 1}`,
          start: Math.round(starts[sample] * 1000) / 1000,
        });
      }
    }
    if (out.length) return out;
  }
  return [];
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

  // capítulos: trilha de texto do QuickTime (iTunes, Apple Books, Libation/AAXClean) ou Nero (chpl, ffmpeg)
  try {
    meta.chapters = await quickTimeChapters(src, inMoov);
  } catch {
    /* trilha de capítulos quebrada: tenta o chpl */
  }

  const udta = child(inMoov, 'udta');
  if (!udta) return meta;
  const inUdta = await boxes(src, udta.start, udta.end);

  const chpl = child(inUdta, 'chpl');
  const chplBytes = chpl ? await readBox(src, chpl) : null;
  const nero = chplBytes ? parseChpl(chplBytes) : [];
  if (nero.length > meta.chapters.length) meta.chapters = nero;

  const metaBox = child(inUdta, 'meta');
  if (!metaBox) return meta;
  // "meta" é FullBox: 4 bytes de versão/flags antes dos filhos
  const ilst = child(await boxes(src, metaBox.start + 4, metaBox.end), 'ilst');
  if (!ilst) return meta;
  const KEYS = [
    '©nam',
    '©ART',
    'aART',
    '©alb',
    'covr',
    '©wrt',
    '©nrt',
    '©mvn',
    '©mvi',
    '©day',
    'ldes',
    'desc',
    '©cmt',
    '©gen',
    '©lan',
  ];
  const text: Record<string, string | undefined> = {};
  /** Tags livres ("----": mean + name + data), como com.apple.iTunes:SERIES. Chave em minúsculas. */
  const free: Record<string, string | undefined> = {};
  for (const item of await boxes(src, ilst.start, ilst.end)) {
    const key = item.type;
    if (key === '----') {
      const kids = await boxes(src, item.start, item.end);
      const name = child(kids, 'name');
      const nameBytes = name ? await readBox(src, name) : null;
      const v = await ilstData(src, item);
      if (nameBytes && nameBytes.length > 4 && v)
        free[utf8(nameBytes.subarray(4)).trim().toLowerCase()] = clean(utf8(v.bytes));
      continue;
    }
    if (!KEYS.includes(key)) continue;
    const v = await ilstData(src, item);
    if (!v) continue;
    if (key === 'covr') {
      if (v.bytes.length > 0) meta.cover = { mime: v.type === 14 ? 'image/png' : 'image/jpeg', bytes: v.bytes };
    } else if (key === '©mvi' && v.type === 21) {
      // número do "movimento": inteiro big-endian
      let n = 0;
      for (const byte of v.bytes) n = n * 256 + byte;
      text[key] = n ? String(n) : undefined;
    } else text[key] = clean(utf8(v.bytes));
  }
  meta.title = text['©nam'];
  meta.author = text['©ART'] ?? text.aART;
  meta.album = text['©alb'];
  extras(meta, {
    // Audible/AAXClean grava ©nrt; o Audiobookshelf e muitos taggers usam o compositor
    narrator: text['©nrt'] ?? free.narrator ?? text['©wrt'],
    series: free.series ?? text['©mvn'],
    index: free['series-part'] ?? free.seriespart ?? text['©mvi'],
    year: text['©day'] ?? free.year,
    language: free.language ?? text['©lan'],
    description: text.ldes ?? text.desc ?? free.description ?? text['©cmt'],
    genre: text['©gen'],
  });
  return meta;
}

// ---------------------------------------------------------------- ID3

const syncsafe = (b: Uint8Array, o: number) =>
  ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);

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
  const t: Record<string, string | undefined> = {};
  /** TXXX: descrição (a chave, em minúsculas) e valor. */
  const free: Record<string, string | undefined> = {};
  for (const f of frames(body, major)) {
    if (['TCOM', 'TYER', 'TDRC', 'TLAN', 'TCON', 'MVNM', 'MVIN', 'TIT1'].includes(f.id)) t[f.id] = textFrame(f.data);
    else if (f.id === 'TXXX' && f.data.length > 1) {
      const enc = f.data[0];
      const end = terminator(f.data, 1, enc);
      const key = clean(decodeText(enc, f.data.subarray(1, end)))?.toLowerCase();
      if (key) free[key] = clean(decodeText(enc, f.data.subarray(end + (enc === 1 || enc === 2 ? 2 : 1))));
    } else if (f.id === 'COMM' && f.data.length > 4 && !t.COMM) {
      // encoding, idioma (3 bytes), descrição curta terminada em zero, texto
      const enc = f.data[0];
      const end = terminator(f.data, 4, enc);
      t.COMM = clean(decodeText(enc, f.data.subarray(end + (enc === 1 || enc === 2 ? 2 : 1))));
    } else if (f.id === 'TIT2') meta.title = textFrame(f.data);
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
      chapters.push({
        title: (sub && textFrame(sub.data)) ?? `Capítulo ${chapters.length + 1}`,
        start: startMs / 1000,
      });
    }
  }
  meta.chapters = chapters.sort((a, b) => a.start - b.start);
  extras(meta, {
    narrator: free.narrator ?? free.narratedby ?? t.TCOM,
    series: free.series ?? free.mvnm ?? t.MVNM,
    index: free['series-part'] ?? free.seriespart ?? t.MVIN,
    year: t.TDRC ?? t.TYER ?? free.year,
    language: t.TLAN ?? free.language,
    description: free.description ?? free.desc ?? t.COMM,
    // TCON pode vir como "(101)" ou "(101)Audiolivro": só o texto interessa
    genre: t.TCON?.replace(/^\(\d+\)/, '').trim() || undefined,
  });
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
