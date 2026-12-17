/**
 * Audiobookshelf (servidor de audiolivros da própria pessoa): o que o Lume entende das respostas da API.
 * Puro, sem React Native; testado em `test/abs.test.ts`. A doc oficial da API está desatualizada, então tudo
 * aqui aceita campo ausente ou com outro tipo sem quebrar.
 */

export interface AbsLibrary {
  id: string;
  name: string;
  /** "book" ou "podcast"; o Lume só lista bibliotecas de livros. */
  mediaType: string;
}

export interface AbsItemSummary {
  id: string;
  title: string;
  author: string;
  narrator?: string;
  series?: string;
  /** Segundos. */
  duration?: number;
  audioFiles: number;
  /** Formato do e-book, quando o item é (ou também tem) um livro para ler. */
  ebookFormat?: string;
}

export interface AbsFile {
  ino: string;
  name: string;
  ext: string;
  size?: number;
  duration?: number;
}

export interface AbsItem extends AbsItemSummary {
  seriesIndex?: number;
  year?: number;
  language?: string;
  description?: string;
  genre?: string;
  chapters: { title: string; start: number }[];
  /** Faixas de áudio em ordem. */
  files: AbsFile[];
  ebook?: AbsFile;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined);
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : Number.NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** Endereço base normalizado: com esquema, sem barra no fim e sem "/api" (o cliente acrescenta). */
export function normalizeAbsUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s)) return null;
  if (!/^https?:\/\//i.test(s)) s = `http://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const path = u.pathname.replace(/\/+$/, '').replace(/\/api$/, '');
    return `${u.protocol}//${u.host}${path}`;
  } catch {
    return null;
  }
}

export function parseLibraries(json: unknown): AbsLibrary[] {
  return arr(obj(json).libraries)
    .map((l) => obj(l))
    .map((l) => ({ id: str(l.id) ?? '', name: str(l.name) ?? '', mediaType: str(l.mediaType) ?? 'book' }))
    .filter((l) => l.id && l.mediaType === 'book');
}

const EBOOK_EXTS = new Set(['epub', 'pdf', 'cbz', 'cbr', 'cbt', 'txt']);

export function parseSummary(item: unknown): AbsItemSummary | null {
  const it = obj(item);
  const media = obj(it.media);
  const meta = obj(media.metadata);
  const id = str(it.id);
  const title = str(meta.title);
  if (!id || !title) return null;
  const authors = arr(meta.authors).map((a) => str(obj(a).name)).filter(Boolean);
  const narrators = arr(meta.narrators).map(str).filter(Boolean);
  const series = arr(meta.series).map((s) => str(obj(s).name)).filter(Boolean);
  const ebookFormat = str(media.ebookFileFormat) ?? str(obj(obj(media.ebookFile).metadata).ext)?.replace(/^\./, '');
  return {
    id,
    title,
    author: str(meta.authorName) ?? authors.join(', '),
    narrator: str(meta.narratorName) ?? (narrators.join(', ') || undefined),
    series: str(meta.seriesName)?.replace(/\s+#[\d.,]+$/, '') ?? series[0],
    duration: num(media.duration),
    audioFiles: num(media.numAudioFiles) ?? num(media.numTracks) ?? arr(media.audioFiles).length,
    ...(ebookFormat && EBOOK_EXTS.has(ebookFormat.toLowerCase()) ? { ebookFormat: ebookFormat.toLowerCase() } : {}),
  };
}

/** Lista (`results`) ou busca (`book[].libraryItem`). */
export function parseItemList(json: unknown): { items: AbsItemSummary[]; total: number } {
  const j = obj(json);
  const raw = Array.isArray(j.results) ? j.results : arr(j.book).map((b) => obj(b).libraryItem);
  const items = raw.map(parseSummary).filter((x): x is AbsItemSummary => !!x);
  return { items, total: num(j.total) ?? items.length };
}

const file = (f: unknown, fallbackName: string): AbsFile | null => {
  const o = obj(f);
  const m = obj(o.metadata);
  const ino = str(o.ino);
  if (!ino) return null;
  const name = str(m.filename) ?? fallbackName;
  const ext = (str(m.ext) ?? name.match(/\.([^.]+)$/)?.[0] ?? '').replace(/^\./, '').toLowerCase();
  return { ino, name, ext, size: num(m.size), duration: num(o.duration) };
};

export function parseItem(json: unknown): AbsItem | null {
  const summary = parseSummary(json);
  if (!summary) return null;
  const media = obj(obj(json).media);
  const meta = obj(media.metadata);
  const files = arr(media.audioFiles)
    .filter((f) => obj(f).exclude !== true && obj(f).invalid !== true)
    .sort((a, b) => (num(obj(a).index) ?? 0) - (num(obj(b).index) ?? 0))
    .map((f, i) => file(f, `faixa-${i + 1}`))
    .filter((f): f is AbsFile => !!f);
  const ebook = file(media.ebookFile, 'livro');
  const firstSeries = obj(arr(meta.series)[0]);
  const year = num(meta.publishedYear) ?? num(str(meta.publishedDate)?.slice(0, 4));
  const genres = arr(meta.genres).map(str).filter(Boolean);
  const chapters = arr(media.chapters)
    .map((c) => obj(c))
    .map((c, i) => ({ title: str(c.title) ?? `Capítulo ${i + 1}`, start: num(c.start) ?? -1 }))
    .filter((c) => c.start >= 0)
    .sort((a, b) => a.start - b.start);
  const description = str(meta.description)
    ?.replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();
  return {
    ...summary,
    duration: summary.duration ?? (files.reduce((n, f) => n + (f.duration ?? 0), 0) || undefined),
    audioFiles: files.length,
    seriesIndex: str(firstSeries.name) ? num(firstSeries.sequence) : undefined,
    year: year && year > 0 ? Math.trunc(year) : undefined,
    language: str(meta.language),
    description: description || undefined,
    genre: genres[0],
    chapters: chapters.length > 1 ? chapters : [],
    files,
    ...(ebook && EBOOK_EXTS.has(ebook.ext) ? { ebook } : {}),
  };
}

/** O que baixar: o áudio (todas as faixas); sem áudio, o e-book. */
export function filesToImport(item: AbsItem): { kind: 'audio' | 'ebook'; files: AbsFile[] } | null {
  if (item.files.length) return { kind: 'audio', files: item.files };
  if (item.ebook) return { kind: 'ebook', files: [item.ebook] };
  return null;
}

/** Nome de arquivo seguro para a cópia local, mantendo a extensão. */
export const safeName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(-120) || 'arquivo';

export interface AbsProgress {
  /** Segundos desde o início do livro. */
  currentTime: number;
  duration: number;
  finished: boolean;
  /** Milissegundos, da última atualização no servidor. */
  lastUpdate: number;
}

/** `GET /api/me/progress/:id`. Resposta que não tem posição vira nulo. */
export function parseProgress(json: unknown): AbsProgress | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const currentTime = num(o.currentTime);
  if (currentTime === null) return null;
  return { currentTime, duration: num(o.duration) ?? 0, finished: o.isFinished === true, lastUpdate: num(o.lastUpdate) ?? 0 };
}
