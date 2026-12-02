import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths, UploadType } from 'expo-file-system';
import { create } from 'zustand';
import { api, authHeader, buildUrl } from './api';
import { isLoggedIn } from './session';
import { docStore } from '../docStore';
import { COLL } from '@/domain/actions';
import { uid } from '@/core/date';
import { events } from '@/core/events';
import { findDuplicate } from '../books/duplicates';
import { readMetadata } from '../books/metadata';
import { nameFromUri, sniffFormat, type Sniffed } from '../books/sniff';
import type { Book, BookFormat } from '@/domain/types';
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

const EXT_FORMAT: Record<string, BookFormat> = { epub: 'epub', pdf: 'pdf', cbz: 'cbz', cbr: 'cbz', txt: 'txt' };
export const SUPPORTED_EXTS = Object.keys(EXT_FORMAT);

const extOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';

export function booksDir() {
  const dir = new Directory(Paths.document, 'books');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Arquivo local do livro. A extensão vem do nome original guardado em `book.uri` (só o nome, não o caminho). */
export function localFileOf(book: Book): File {
  const ext = extOf(book.uri ?? '') || book.format;
  return new File(booksDir(), `${book.id}.${ext}`);
}

export const hasLocalFile = (book: Book) => !!localFileOf(book)?.exists;

const titleFromFilename = (name: string) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Sem título';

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
async function importAsset(asset: Incoming, format: BookFormat, ext: string): Promise<Book> {
  const id = uid('bk');
  const dest = new File(booksDir(), `${id}.${ext}`);
  await new File(asset.uri).copy(dest);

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
    uri: asset.name, // só o nome original; o caminho real é calculado por aparelho
    size: asset.size ?? undefined,
    addedAt: Date.now(),
  };
  await docStore.put(COLL.books, book);
  return book;
}

type Incoming = { uri: string; name: string; size?: number | null };

/** Importa um arquivo já no aparelho, anotando o resultado. Repetido é pulado; sem arquivo local, reconecta. */
async function importOne(asset: Incoming, result: ImportResult, sniffed?: Sniffed | null) {
  try {
    const byName = EXT_FORMAT[extOf(asset.name)];
    const kind = sniffed ?? (byName ? { format: byName, ext: extOf(asset.name) } : null);
    if (!kind) throw new Error('Formato não suportado. Use EPUB, PDF, CBZ, CBR ou TXT.');
    const dup = findDuplicate(booksSnapshot(), asset.name, asset.size ?? undefined);
    if (dup) {
      // o livro pode ter chegado por backup ou sincronização, sem o arquivo neste aparelho: o caminho é por aparelho
      // e não sincroniza, então escolher o mesmo arquivo de novo reconecta em vez de recusar como repetido
      const dest = localFileOf(dup);
      if (dest && !dest.exists) {
        await new File(asset.uri).copy(dest);
        events.emit('book:file-changed', { bookId: dup.id });
        result.restored.push(asset.name);
      } else {
        result.duplicates.push(asset.name);
      }
      return;
    }
    result.added.push(await importAsset(asset, kind.format, kind.ext));
  } catch (e) {
    result.failed.push({ name: asset.name, error: e instanceof Error ? e.message : String(e) });
  }
}

const dropTemp = (uri: string) => {
  try {
    new File(uri).delete();
  } catch {
    /* a cópia temporária já não existe */
  }
};

/** Escolhe um ou vários arquivos e cria os livros. Repetidos são pulados; um arquivo com erro não derruba os outros. */
export async function importBooks(): Promise<ImportResult> {
  const result: ImportResult = { added: [], restored: [], duplicates: [], failed: [] };
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: true });
  if (res.canceled || !res.assets?.length) return result;
  for (const asset of res.assets) {
    await importOne(asset, result);
    dropTemp(asset.uri);
  }
  return result;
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
    if (!kind || cache.size <= 0) throw new Error('Escolha um arquivo EPUB, PDF, CBZ ou TXT válido.');
    if (kind.ext === 'cbr') throw new Error('Para ler este quadrinho, converta o arquivo CBR em CBZ.');
    const book = docStore.get<Book>(COLL.books, bookId);
    if (!book) throw new Error('Este livro não está mais na estante.');
    if (hasLocalFile(book)) throw new Error('Este livro já tem um arquivo neste aparelho.');
    const original = extOf(asset.name) === kind.ext ? asset.name : `${asset.name}.${kind.ext}`;
    destination = new File(booksDir(), `${book.id}.${kind.ext}`);
    if (destination.exists) throw new Error('Este livro já tem um arquivo neste aparelho.');
    await cache.copy(destination);
    copied = true;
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
    if (copied && destination) dropTemp(destination.uri);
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
  const ext = extOf(remote.filename) || book.format;
  const dest = new File(booksDir(), `${book.id}.${ext}`);
  setBusy(book.id, 0);
  try {
    const task = File.createDownloadTask(buildUrl(`/v1/files/${encodeURIComponent(book.id)}`), dest, {
      headers: authHeader(),
      onProgress: (p: { bytesWritten: number; totalBytes: number }) => setBusy(book.id, p.totalBytes ? p.bytesWritten / p.totalBytes : 0),
    });
    const out = await task.downloadAsync();
    if (!out) throw new Error('Download interrompido.');
    // garante que a extensão guardada no livro bate com a do arquivo baixado
    if (book.uri !== remote.filename) await docStore.put(COLL.books, { ...book, uri: remote.filename });
  } finally {
    setBusy(book.id, null);
  }
}

/** Remove só a cópia deste aparelho (o servidor continua com o arquivo). */
export function removeLocalFile(book: Book) {
  const f = localFileOf(book);
  if (f?.exists) {
    f.delete();
    events.emit('book:file-changed', { bookId: book.id });
  }
}

export async function deleteFromServer(book: Book) {
  await api(`/v1/files/${encodeURIComponent(book.id)}`, { method: 'DELETE' });
  await refreshRemoteFiles();
}
