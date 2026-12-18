import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths, UploadType } from 'expo-file-system';
import { create } from 'zustand';
import { api, authHeader, buildUrl } from './api';
import { tNow } from '@/core/i18n';
import { isLoggedIn, useServer } from './session';
import { docStore } from '../docStore';
import { COLL } from '@/domain/actions';
import { uid } from '@/core/date';
import { logFailure } from '@/core/diagnostics';
import { events } from '@/core/events';
import { fillComicMetadata } from '../books/comicFill';
import { findDuplicate } from '../books/duplicates';
import { audioBookFields, readMetadata, readTrackTags, thumbnail } from '../books/metadata';
import { AUDIO_EXTS, audioProgress, commonTitle, isAudioExt, naturalCompare, totalDuration, trackTitle } from '@/domain/audiobook';
import { titleFromFilename } from '../books/names';
import { nameFromUri, sniffFormat, type Sniffed } from '../books/sniff';
import { comicNativeAvailable, extractComicToCbz, isUnreadableComic } from '../books/comicArchive';
import { MOBI_EXTS, mobiToEpub } from '../books/mobi';
import type { AudioTrack, Book, BookFormat } from '@/domain/types';
import { booksSnapshot } from '@/domain/books';

/**
 * Arquivos dos livros. O arquivo mora no aparelho em `documentos/books/<id>.<ext>` e, se a pessoa
 * quiser, também no servidor. O CAMINHO LOCAL NUNCA É SINCRONIZADO (cada aparelho tem o seu); o que
 * vale é "existe um arquivo com este nome aqui?".
 */

export interface RemoteFile {
  bookId: string;
  filename: string;
  size: number;
  sha256: string;
}

interface RemoteState {
  files: Record<string, RemoteFile>;
  loaded: boolean;
  /** Livros com envio/download em andamento (id → 0..1). */
  busy: Record<string, number>;
}

export const useRemoteFiles = create<RemoteState>(() => ({ files: {}, loaded: false, busy: {} }));

export const setBusy = (id: string, v: number | null) =>
  useRemoteFiles.setState((s) => {
    const busy = { ...s.busy };
    if (v === null) delete busy[id];
    else busy[id] = v;
    return { busy };
  });

export async function refreshRemoteFiles() {
  if (!isLoggedIn()) {
    useRemoteFiles.setState({ files: {}, loaded: false });
    return;
  }
  const r = await api<{ files: RemoteFile[] }>('/v1/files');
  useRemoteFiles.setState({ files: Object.fromEntries(r.files.map((f) => [f.bookId, f])), loaded: true });
}

const MOBI_SET: ReadonlySet<string> = new Set(MOBI_EXTS);
const isMobiName = (name: string) => MOBI_SET.has(extOf(name));
/** Nome com que um MOBI/AZW é guardado: EPUB, porque é isso que o arquivo passa a ser no aparelho. */
const epubName = (name: string) => name.replace(/\.[^.]+$/, '') + '.epub';

const EXT_FORMAT: Record<string, BookFormat> = {
  epub: 'epub', pdf: 'pdf', cbz: 'cbz', cbr: 'cbz', cbt: 'cbz', cb7: 'cbz', txt: 'txt',
  ...Object.fromEntries(MOBI_EXTS.map((ext) => [ext, 'epub' as const])),
  ...Object.fromEntries(AUDIO_EXTS.map((ext) => [ext, 'audio' as const])),
};
export const SUPPORTED_EXTS = Object.keys(EXT_FORMAT);

const extOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';

export function booksDir() {
  const dir = new Directory(Paths.document, 'books');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Arquivo de uma faixa do audiolivro. Uma faixa só usa o arquivo normal do livro; várias ficam em `<id>.t<n>.<ext>`. */
export function audioTrackFile(book: Book, index: number): File {
  const tracks = book.audio?.tracks ?? [];
  if (tracks.length < 2) return localFileOf(book);
  const t = tracks[Math.max(0, Math.min(index, tracks.length - 1))];
  return new File(booksDir(), `${book.id}.t${index}.${t.ext}`);
}

/** Arquivo local do livro. A extensão vem do nome original guardado em `book.uri` (só o nome, não o caminho). */
export function localFileOf(book: Book): File {
  // audiolivro de várias faixas: o "arquivo do livro" é a primeira faixa (basta para saber se está no aparelho)
  if ((book.audio?.tracks.length ?? 0) > 1) return new File(booksDir(), `${book.id}.t0.${book.audio!.tracks[0].ext}`);
  const ext = extOf(book.uri ?? '') || book.format;
  return new File(booksDir(), `${book.id}.${ext}`);
}

export function bookFiles(book: Book): File[] {
  return book.audio && book.audio.tracks.length > 1
    ? book.audio.tracks.map((_, index) => audioTrackFile(book, index)) : [localFileOf(book)];
}

export function fileInventory(book: Book) {
  const files = bookFiles(book);
  let total = 0;
  let missing = false;
  for (const file of files) {
    const size = file.exists ? file.size : 0;
    if (!size) missing = true;
    total += size;
  }
  return { files, total, missing: missing && !!(book.uri || book.audio?.tracks.length) };
}

export const hasLocalFile = (book: Book) => !!localFileOf(book)?.exists;


export const COVERS: [string, string][] = [
  ['#1E2633', '#C8372D'],
  ['#2A1416', '#E0A458'],
  ['#E9E2D6', '#0E0E0F'],
  ['#16202E', '#9DB3CF'],
  ['#3A0F14', '#E9E2D6'],
  ['#232326', '#E9E2D6'],
];
export const SHAPES = ['arch', 'dot', 'band'] as const;

export interface ImportResult {
  added: Book[];
  /** Nomes dos arquivos que reconectaram um livro já na estante cujo arquivo não estava neste aparelho. */
  restored: string[];
  /** Nomes dos arquivos que já estavam na estante. */
  duplicates: string[];
  failed: { name: string; error: string }[];
}

/** Cria o livro a partir de um arquivo já escolhido: guarda a cópia no aparelho e grava na estante. */
async function importAsset(asset: Incoming, format: BookFormat, ext: string, fromMobi = false): Promise<Book> {
  const id = uid('bk');
  const dest = new File(booksDir(), `${id}.${ext}`);
  if (fromMobi) {
    // MOBI/AZW entra convertido: a estante e o leitor só conhecem EPUB
    await dest.write(mobiToEpub(new Uint8Array(await new File(asset.uri).arrayBuffer())));
  } else {
    await new File(asset.uri).copy(dest);
  }

  const meta = await readMetadata(dest, format);
  const [bg, fg] = COVERS[Math.floor(Math.random() * COVERS.length)];
  const book: Book = {
    id,
    title: meta.title?.trim() || titleFromFilename(asset.name),
    author: meta.author ?? '',
    genre: 'Importados',
    pages: meta.pages ?? 0,
    thumb: meta.thumb,
    read: 0,
    rating: 0,
    description: '',
    cover: { bg, fg, shape: SHAPES[Math.floor(Math.random() * SHAPES.length)] },
    format,
    uri: fromMobi ? epubName(asset.name) : asset.name, // só o nome original; o caminho real é calculado por aparelho
    size: fromMobi ? dest.size : (asset.size ?? undefined),
    addedAt: Date.now(),
    ...(meta.audio ? { audio: meta.audio, genre: 'Audiolivros' } : {}),
    ...(meta.genre ? { genre: meta.genre.slice(0, 40) } : {}),
    ...(meta.description ? { description: meta.description.slice(0, 4000) } : {}),
    ...(meta.series ? { series: meta.series, ...(meta.seriesIndex !== undefined ? { seriesIndex: meta.seriesIndex } : {}) } : {}),
    ...(meta.tags ? { tags: meta.tags } : {}),
    ...(meta.comic ? { comic: meta.comic } : {}),
    ...(meta.narrator ? { narrator: meta.narrator } : {}),
    ...(meta.year ? { year: meta.year } : {}),
    ...(meta.language ? { language: meta.language } : {}),
  };
  await docStore.put(COLL.books, book);
  return book;
}

type Incoming = { uri: string; name: string; size?: number | null };

/** Importa um arquivo já no aparelho, anotando o resultado. Repetido é pulado; sem arquivo local, reconecta. */
async function importOne(asset: Incoming, result: ImportResult, sniffed?: Sniffed | null) {
  try {
    const byName = EXT_FORMAT[extOf(asset.name)];
    const fromMobi = isMobiName(asset.name) || sniffed?.mobi === true;
    const kind = sniffed ?? (byName ? { format: byName, ext: fromMobi ? 'epub' : extOf(asset.name) } : null);
    if (!kind) throw new Error('Formato não suportado. Use EPUB, MOBI, AZW, PDF, CBZ, CBR, CBT, CB7, TXT ou áudio (M4B, MP3...).');
    // MOBI chega com um tamanho e sai convertido com outro: o nome convertido é o que identifica o repetido
    const dup = findDuplicate(booksSnapshot(), fromMobi ? epubName(asset.name) : asset.name, fromMobi ? undefined : asset.size ?? undefined);
    if (dup) {
      // o livro pode ter chegado por backup ou sincronização, sem o arquivo neste aparelho: o caminho é por aparelho
      // e não sincroniza, então escolher o mesmo arquivo de novo reconecta em vez de recusar como repetido
      const dest = localFileOf(dup);
      if (dest && !dest.exists) {
        if (fromMobi) await dest.write(mobiToEpub(new Uint8Array(await new File(asset.uri).arrayBuffer())));
        else await new File(asset.uri).copy(dest);
        events.emit('book:file-changed', { bookId: dup.id });
        result.restored.push(asset.name);
      } else {
        result.duplicates.push(asset.name);
      }
      return;
    }
    result.added.push(await importAsset(asset, kind.format, kind.ext, fromMobi));
  } catch (e) {
    result.failed.push({ name: asset.name, error: e instanceof Error ? e.message : String(e) });
  }
}

/**
 * Apaga uma cópia temporária NOSSA. Só mexe no que está no cache do app: um `content://` vindo do seletor
 * ou de outro app é o arquivo original da pessoa e nunca é apagado.
 */
const dropTemp = (uri: string) => {
  if (!uri.startsWith(Paths.cache.uri)) return;
  try {
    new File(uri).delete();
  } catch {
    /* a cópia temporária já não existe */
  }
};

/** Metadados que outra fonte já conhece (ex.: Audiobookshelf) e valem mais que as tags do arquivo. */
export type KnownMeta = Partial<Pick<Book, 'title' | 'author' | 'narrator' | 'series' | 'seriesIndex' | 'year' | 'language' | 'description' | 'genre' | 'thumb' | 'absId'>> & {
  chapters?: { title: string; start: number }[];
};

/**
 * Importa arquivos já baixados para o cache do app (de outro servidor da pessoa), como se tivessem sido escolhidos:
 * várias faixas de áudio viram um audiolivro. Depois aplica o que a fonte sabe por cima das tags. As cópias
 * temporárias são apagadas no fim.
 */
export async function importDownloaded(files: Incoming[], known: KnownMeta = {}): Promise<ImportResult> {
  const result: ImportResult = { added: [], restored: [], duplicates: [], failed: [] };
  try {
    const audio = files.filter((f) => isAudioExt(extOf(f.name)));
    if (audio.length >= 2) await importAudioTracks(audio, result);
    else if (files[0]) await importOne(files[0], result);
    const { chapters, ...fields } = known;
    const patch = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== '')) as Partial<Book>;
    for (const [i, added] of result.added.entries()) {
      const current = docStore.get<Book>(COLL.books, added.id);
      if (!current) continue;
      const next: Book = {
        ...current,
        ...patch,
        ...(patch.description ? { description: patch.description.slice(0, 4000) } : {}),
        ...(current.audio && chapters && chapters.length > 1 ? { audio: { ...current.audio, chapters } } : {}),
      };
      await docStore.put(COLL.books, next);
      result.added[i] = next;
    }
  } finally {
    for (const f of files) dropTemp(f.uri);
  }
  return result;
}

/** Escolhe um ou vários arquivos e cria os livros. Repetidos são pulados; um arquivo com erro não derruba os outros. */
export async function importBooks(
  onProgress?: (done: number, total: number) => void,
  /** Chamado antes de copiar, com os arquivos que já estão na estante. `false` cancela tudo. */
  confirmDuplicates?: (names: string[]) => Promise<boolean>,
): Promise<ImportResult> {
  const result: ImportResult = { added: [], restored: [], duplicates: [], failed: [] };
  // sem cópia intermediária no cache: o arquivo é copiado uma vez só, direto para a pasta dos livros
  // (um audiolivro de 500 MB não ocupa o dobro durante a importação; no Expo Go, o cache do seletor nem é legível)
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: false, multiple: true });
  if (res.canceled || !res.assets?.length) return result;
  if (confirmDuplicates) {
    const owned = booksSnapshot();
    const repeated = res.assets
      .filter((a) => {
        const dup = findDuplicate(owned, isMobiName(a.name) ? epubName(a.name) : a.name, isMobiName(a.name) ? undefined : a.size ?? undefined);
        return !!dup && localFileOf(dup).exists;
      })
      .map((a) => a.name);
    if (repeated.length && !(await confirmDuplicates(repeated))) {
      for (const asset of res.assets) dropTemp(asset.uri);
      return result;
    }
  }
  // várias faixas de áudio escolhidas juntas (MP3 e afins; M4B já é o livro inteiro) viram UM audiolivro
  const tracks = res.assets.filter((a) => isAudioExt(extOf(a.name)) && extOf(a.name) !== 'm4b');
  const grouped = tracks.length >= 2 ? new Set(tracks) : new Set<(typeof tracks)[number]>();
  const total = res.assets.length - grouped.size + (grouped.size ? 1 : 0);
  let done = 0;
  onProgress?.(0, total);
  if (grouped.size) {
    await importAudioTracks([...grouped], result);
    onProgress?.(++done, total);
  }
  for (const asset of res.assets) {
    if (!grouped.has(asset)) {
      await importOne(asset, result);
      onProgress?.(++done, total);
    }
    dropTemp(asset.uri);
  }
  return result;
}

/**
 * Audiolivro de várias faixas: as faixas em ordem natural do nome ("2 -" antes de "10 -"), cada uma copiada
 * para `<id>.t<n>.<ext>`. Título pelo álbum ou pelo começo comum dos nomes; autor e capa da primeira faixa.
 * Fica só neste aparelho (o servidor guarda um arquivo por livro).
 */
async function importAudioTracks(assets: Incoming[], result: ImportResult) {
  const sorted = [...assets].sort((a, b) => naturalCompare(a.name, b.name));
  const first = sorted[0];
  try {
    if (findDuplicate(booksSnapshot(), first.name, undefined)) {
      result.duplicates.push(first.name);
      return;
    }
    const id = uid('bk');
    const audioTracks: AudioTrack[] = [];
    const copied: File[] = [];
    try {
      for (const [i, a] of sorted.entries()) {
        const ext = extOf(a.name);
        const dest = new File(booksDir(), `${id}.t${i}.${ext}`);
        await new File(a.uri).copy(dest);
        copied.push(dest);
        const tags = await readTrackTags(dest).catch(() => null);
        audioTracks.push({ title: tags?.title ?? trackTitle(a.name, i), ext, ...(tags?.duration ? { duration: tags.duration } : {}) });
      }
    } catch (e) {
      for (const f of copied) {
        try {
          f.delete();
        } catch {
          /* já não existe */
        }
      }
      throw e;
    }
    const tags = await readTrackTags(copied[0]).catch(() => null);
    let thumb: string | undefined;
    if (tags?.cover) thumb = await thumbnail(tags.cover.bytes, tags.cover.mime === 'image/png' ? 'capa.png' : 'capa.jpg').catch(() => undefined);
    const total = totalDuration(audioTracks);
    const [bg, fg] = COVERS[Math.floor(Math.random() * COVERS.length)];
    const book: Book = {
      id,
      title: tags?.album ?? (commonTitle(sorted.map((a) => a.name)) || titleFromFilename(first.name)),
      author: tags?.author ?? '',
      genre: 'Audiolivros',
      pages: audioProgress(0, total).pages,
      thumb,
      read: 0,
      rating: 0,
      description: '',
      cover: { bg, fg, shape: SHAPES[Math.floor(Math.random() * SHAPES.length)] },
      format: 'audio',
      uri: first.name,
      size: sorted.reduce((n, a) => n + (a.size ?? 0), 0) || undefined,
      addedAt: Date.now(),
      audio: { tracks: audioTracks },
      ...(tags ? audioBookFields(tags) : {}),
    };
    await docStore.put(COLL.books, book);
    result.added.push(book);
  } catch (e) {
    result.failed.push({ name: first.name, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Anexa um arquivo a um registro da estante sem criar outro livro nem trocar seus metadados. */
export async function attachBookFile(bookId: string): Promise<boolean> {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  const asset = picked.assets?.[0];
  if (picked.canceled || !asset) return false;
  const cache = new File(asset.uri);
  let destination: File | undefined;
  let copied = false;
  try {
    const handle = cache.open();
    let head: Uint8Array;
    try { head = await handle.readBytes(100); } finally { handle.close(); }
    const signature = sniffFormat('', head);
    const kind = signature?.ext === 'cbr' ? signature : sniffFormat(asset.name, head);
    if (!kind || cache.size <= 0) throw new Error('Escolha um arquivo EPUB, PDF, CBZ, CBR, CB7 ou TXT válido.');
    const book = docStore.get<Book>(COLL.books, bookId);
    if (!book) throw new Error('Este livro não está mais na estante.');
    if (hasLocalFile(book)) throw new Error('Este livro já tem um arquivo neste aparelho.');
    const original = kind.mobi ? epubName(asset.name) : extOf(asset.name) === kind.ext ? asset.name : `${asset.name}.${kind.ext}`;
    destination = new File(booksDir(), `${book.id}.${kind.ext}`);
    if (destination.exists) throw new Error('Este livro já tem um arquivo neste aparelho.');
    copied = true;
    if (kind.mobi) await destination.write(mobiToEpub(new Uint8Array(await cache.arrayBuffer())));
    else await cache.copy(destination);
    const metadata = await readMetadata(destination, kind.format);
    const current = docStore.get<Book>(COLL.books, bookId);
    if (!current) throw new Error('Este livro foi removido da estante.');
    await docStore.put(COLL.books, {
      ...current, format: kind.format, uri: original, size: destination.size,
      thumb: current.thumb ?? metadata.thumb, pages: current.pages || metadata.pages || 0,
    });
    events.emit('book:file-changed', { bookId });
    return true;
  } catch (error) {
    if (copied && destination) {
      try { if (destination.exists) destination.delete(); }
      catch (cleanupError) { logFailure('limpar arquivo anexado incompleto')(cleanupError); }
    }
    throw error;
  } finally {
    dropTemp(cache.uri);
  }
}

/**
 * Importa o que outro app mandou ("Abrir com Lume", `content://` ou `file://`). Copia para o cache, descobre o
 * formato (pelo nome ou pelo conteúdo) e segue o mesmo caminho do botão de importar.
 */
export async function importFromUri(uri: string): Promise<ImportResult> {
  const result: ImportResult = { added: [], restored: [], duplicates: [], failed: [] };
  const fallback = nameFromUri(uri) || 'livro';
  const tmp = new File(Paths.cache, `incoming-${uid('in')}`);
  try {
    await new File(uri).copy(tmp);
    const handle = tmp.open();
    let head: Uint8Array;
    try {
      head = await handle.readBytes(100);
    } finally {
      handle.close();
    }
    const sniffed = sniffFormat(fallback, head);
    // sem extensão no nome, dá uma ao livro para não ficar "1234" (e o duplicado também se reconhece por ela)
    const name = sniffed && !EXT_FORMAT[extOf(fallback)] ? `${fallback}.${sniffed.ext}` : fallback;
    await importOne({ uri: tmp.uri, name, size: tmp.size }, result, sniffed);
  } catch (e) {
    result.failed.push({ name: fallback, error: e instanceof Error ? e.message : String(e) });
  } finally {
    dropTemp(tmp.uri);
  }
  return result;
}

/** Envia o arquivo local para o servidor. */
export async function uploadBook(book: Book) {
  if ((book.audio?.tracks.length ?? 0) > 1) throw new Error('Audiolivro com várias faixas fica só neste aparelho: o servidor guarda um arquivo por livro. Junte as faixas num M4B para enviar.');
  const file = localFileOf(book);
  if (!file?.exists) throw new Error('Este aparelho não tem o arquivo do livro.');
  setBusy(book.id, 0);
  try {
    const res = await file.upload(buildUrl(`/v1/files/${encodeURIComponent(book.id)}`, { name: book.uri ?? file.name }), {
      httpMethod: 'PUT',
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      headers: authHeader(),
      onProgress: (p: { bytesSent: number; totalBytes: number }) => setBusy(book.id, p.totalBytes ? p.bytesSent / p.totalBytes : 0),
    });
    if (res.status === 401) throw new Error('Sua sessão acabou. Entre de novo.');
    if (res.status >= 300) {
      let msg = `O servidor recusou o envio (${res.status}).`;
      try {
        msg = JSON.parse(res.body).message ?? msg;
      } catch {
        /* corpo sem JSON */
      }
      throw new Error(msg);
    }
    await refreshRemoteFiles();
  } finally {
    setBusy(book.id, null);
  }
}

/** Baixa o arquivo do servidor para este aparelho. */
export async function downloadBook(book: Book) {
  const remote = useRemoteFiles.getState().files[book.id];
  if (!remote) throw new Error('O servidor não tem o arquivo deste livro.');
  if (useRemoteFiles.getState().busy[book.id] !== undefined) return;
  const { url, token } = useServer.getState();
  const ext = extOf(remote.filename) || book.format;
  const dir = booksDir();
  const dest = new File(dir, `${book.id}.${ext}`);
  const tempName = uid('download') + '.part';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stalled = false;
  setBusy(book.id, 0);
  try {
    let written = 0;
    const resetTimeout = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { stalled = true; task.cancel(); }, 60_000);
    };
    const task = File.createDownloadTask(buildUrl(`/v1/files/${encodeURIComponent(book.id)}`), new File(dir, tempName), {
      headers: authHeader(),
      onProgress: ({ bytesWritten, totalBytes }) => {
        if (bytesWritten > written) {
          written = bytesWritten;
          resetTimeout();
        }
        setBusy(book.id, totalBytes > 0 ? bytesWritten / totalBytes : 0);
      },
    });
    resetTimeout();
    const out = await task.downloadAsync();
    clearTimeout(timer);
    if (!out || !out.size || out.size !== remote.size || await out.digest('SHA-256') !== remote.sha256) throw new Error(tNow('files.incomplete'));
    const current = docStore.get<Book>(COLL.books, book.id);
    const session = useServer.getState();
    if (!current || docStore.isDeleting(COLL.books, book.id) || current.uri !== book.uri || current.format !== book.format
      || session.token !== token || session.url !== url || useRemoteFiles.getState().files[book.id]?.sha256 !== remote.sha256
      || (dest.exists && dest.size > 0) || (hasLocalFile(current) && localFileOf(current).size > 0)) throw new Error(tNow('files.changed'));
    if (dest.exists) dest.delete();
    out.moveSync(dest);
    try {
      if (current.uri !== remote.filename || current.size !== remote.size) {
        const updated: Book = { ...current, uri: remote.filename, size: remote.size };
        await docStore.writeBatch([{ collection: COLL.books, doc: updated }]);
      }
    } catch (error) {
      if (dest.exists) dest.delete();
      throw error;
    }
    events.emit('book:file-changed', { bookId: book.id });
  } catch (error) {
    if (stalled) throw new Error(tNow('files.stalled'));
    throw error;
  } finally {
    clearTimeout(timer);
    setBusy(book.id, null);
    try {
      const temp = new File(dir, tempName);
      if (temp.exists) temp.delete();
    } catch (error) { logFailure('limpeza do download')(error); }
  }
}

/** O quadrinho é um CBR/CB7 que o JS não abre (RAR comprimido, RAR5 ou 7z). */
export const isUnreadableCbr = isUnreadableComic;

/**
 * Depois que o CBR/CB7 vira CBZ, o ComicInfo.xml finalmente pode ser lido. Completa série, número, sinopse,
 * tags e capa sem apagar o que a pessoa já editou (veja `fillComicMetadata`).
 */
async function completeComicMetadata(book: Book, file: File) {
  try {
    const metadata = await readMetadata(file, 'cbz');
    const current = docStore.get<Book>(COLL.books, book.id);
    if (!current || current.uri !== book.uri) return;
    const patch = fillComicMetadata(current, metadata);
    if (Object.keys(patch).length) await docStore.put(COLL.books, { ...current, ...patch });
  } catch (error) {
    logFailure('metadados do quadrinho')(error);
  }
}

/**
 * CBR/CB7 → CBZ neste aparelho (módulo nativo). Troca o arquivo local; o original some depois que o CBZ chegou.
 * Devolve false se este build não tiver o módulo (Expo Go).
 */
export async function convertComicOnDevice(book: Book): Promise<boolean> {
  if (!comicNativeAvailable()) return false;
  const src = localFileOf(book);
  if (!src.exists) throw new Error('Este aparelho não tem o arquivo do livro.');
  setBusy(book.id, 0);
  try {
    const dest = new File(booksDir(), `${book.id}.cbz`);
    await extractComicToCbz(src, dest);
    const current = docStore.get<Book>(COLL.books, book.id);
    if (!current) throw new Error('Este livro foi removido da estante.');
    const uri = (current.uri ?? 'quadrinho.cbr').replace(/\.[^.]+$/, '') + '.cbz';
    const converted: Book = { ...current, uri, size: dest.size, format: 'cbz' };
    await docStore.put(COLL.books, converted);
    if (src.uri !== dest.uri && src.exists) src.delete();
    events.emit('book:file-changed', { bookId: book.id });
    await completeComicMetadata(converted, dest);
    return true;
  } finally {
    setBusy(book.id, null);
  }
}

/**
 * CBR/CB7 → CBZ pelo servidor, se o aparelho não descompactar. Envia o arquivo, baixa o CBZ,
 * troca o arquivo local e o nome (.cbr/.cb7 → .cbz). O original some só depois que o novo chegou.
 */
export async function convertCbrOnServer(book: Book): Promise<void> {
  if (!isLoggedIn()) throw new Error('Entre no seu servidor Lume para converter este CBR.');
  const src = localFileOf(book);
  if (!src.exists) throw new Error('Este aparelho não tem o arquivo do livro.');
  setBusy(book.id, 0);
  try {
    const res = await src.upload(buildUrl('/v1/convert/cbz'), {
      httpMethod: 'POST',
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      headers: authHeader(),
      onProgress: (p: { bytesSent: number; totalBytes: number }) => setBusy(book.id, p.totalBytes ? (p.bytesSent / p.totalBytes) * 0.6 : 0),
    });
    let body: { id?: string; message?: string } = {};
    try {
      body = JSON.parse(res.body);
    } catch {
      /* corpo sem JSON */
    }
    if (res.status === 401) throw new Error('Sua sessão acabou. Entre de novo.');
    if (res.status === 404) throw new Error('Este servidor não converte CBR. Atualize o servidor Lume.');
    if (res.status >= 300 || !body.id) throw new Error(body.message ?? `O servidor recusou a conversão (${res.status}).`);

    const dest = new File(booksDir(), `${book.id}.cbz`);
    const task = File.createDownloadTask(buildUrl(`/v1/convert/${encodeURIComponent(body.id)}`), dest, {
      headers: authHeader(),
      onProgress: (p: { bytesWritten: number; totalBytes: number }) => setBusy(book.id, 0.6 + (p.totalBytes ? (p.bytesWritten / p.totalBytes) * 0.4 : 0)),
    });
    if (!(await task.downloadAsync())) throw new Error('Download interrompido.');

    const current = docStore.get<Book>(COLL.books, book.id);
    if (!current) throw new Error('Este livro foi removido da estante.');
    const uri = (current.uri ?? 'quadrinho.cbr').replace(/\.[^.]+$/, '') + '.cbz';
    const converted: Book = { ...current, uri, size: dest.size, format: 'cbz' };
    await docStore.put(COLL.books, converted);
    if (src.uri !== dest.uri && src.exists) src.delete();
    events.emit('book:file-changed', { bookId: book.id });
    await completeComicMetadata(converted, dest);
  } finally {
    setBusy(book.id, null);
  }
}

/** Remove só a cópia deste aparelho (o servidor continua com o arquivo). */
export function removeLocalFile(book: Book) {
  const files = bookFiles(book);
  let removed = false;
  for (const f of files) {
    if (f?.exists) {
      f.delete();
      removed = true;
    }
  }
  if (removed) events.emit('book:file-changed', { bookId: book.id });
}

export async function deleteFromServer(book: Book) {
  await api(`/v1/files/${encodeURIComponent(book.id)}`, { method: 'DELETE' });
  await refreshRemoteFiles();
}
