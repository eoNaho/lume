import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths, UploadType } from 'expo-file-system';
import { create } from 'zustand';
import { api, authHeader, buildUrl } from './api';
import { isLoggedIn } from './session';
import { docStore } from '../docStore';
import { COLL } from '@/domain/actions';
import { uid } from '@/core/date';
import { readMetadata } from '../books/metadata';
import type { Book, BookFormat } from '@/domain/types';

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

const setBusy = (id: string, v: number | null) =>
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

const EXT_FORMAT: Record<string, BookFormat> = { epub: 'epub', pdf: 'pdf', cbz: 'cbz', cbr: 'cbz' };
export const SUPPORTED_EXTS = Object.keys(EXT_FORMAT);

const extOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? '';

function booksDir() {
  const dir = new Directory(Paths.document, 'books');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Arquivo local do livro. A extensão vem do nome original guardado em `book.uri` (só o nome, não o caminho). */
export function localFileOf(book: Book): File | null {
  if (book.format === 'sample') return null;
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

const COVERS: [string, string][] = [
  ['#1E2633', '#C8372D'],
  ['#2A1416', '#E0A458'],
  ['#E9E2D6', '#0E0E0F'],
  ['#16202E', '#9DB3CF'],
  ['#3A0F14', '#E9E2D6'],
  ['#232326', '#E9E2D6'],
];
const SHAPES = ['arch', 'dot', 'band'] as const;

/** Escolhe um arquivo, guarda uma cópia no aparelho e cria o livro na estante. */
export async function importBook(): Promise<Book | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];

  const ext = extOf(asset.name);
  const format = EXT_FORMAT[ext];
  if (!format) throw new Error('Formato não suportado. Use EPUB, PDF, CBZ ou CBR.');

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
    addedAt: Date.now(),
  };
  await docStore.put(COLL.books, book);
  new File(asset.uri).delete();
  return book;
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
  if (f?.exists) f.delete();
}

export async function deleteFromServer(book: Book) {
  await api(`/v1/files/${encodeURIComponent(book.id)}`, { method: 'DELETE' });
  await refreshRemoteFiles();
}
