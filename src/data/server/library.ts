import { events } from '@/core/events';
import { tNow } from '@/core/i18n';
import { File } from 'expo-file-system';
import { COLL } from '@/domain/actions';
import type { Book, BookFormat } from '@/domain/types';
import { readMetadata, thumbnail } from '../books/metadata';
import { docStore } from '../docStore';
import { ApiError, api, authHeader, buildUrl } from './api';
import { COVERS, SHAPES, booksDir, hasLocalFile, localFileOf, setBusy, uploadBook } from './files';
import { useServer } from './session';
import { booksSnapshot } from '@/domain/books';

/**
 * Catálogo compartilhado do servidor e as fontes (providers) que ele oferece. O app só conversa com o servidor:
 * nem a busca nem as capas vão direto às fontes externas.
 */

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  description: string;
  language: string;
  genre: string;
  format: BookFormat;
  filename: string;
  size: number;
  sha256: string;
  hasCover: boolean;
  /** `upload` (publicado por alguém) ou o id da fonte de onde veio. */
  source: string;
  addedAt: number;
  addedByName: string | null;
  /** Foi esta pessoa quem publicou (pode remover). */
  mine: boolean;
}

export interface ProviderInfo {
  id: string;
  name: string;
  description: string;
  kind: 'builtin' | 'opds';
}

export interface ProviderItem {
  ref: string;
  title: string;
  author: string;
  language: string;
  year: number | null;
  genre: string;
  description: string;
  /** Caminho (no servidor) da capa, para `providerCoverSource`. */
  cover: string | null;
  formats: { format: BookFormat; size: number | null }[];
  /** Falso quando a obra foi encontrada, mas não há edição com download público direto. */
  canDownload?: boolean;
  /** Fonte original; preenchida também nos resultados da busca global. */
  providerId?: string;
  providerName?: string;
  /** Busca global: a mesma obra encontrada em outras fontes (o resultado é a melhor delas). */
  alsoIn?: { providerId: string; providerName: string; ref: string; formats: { format: BookFormat; size: number | null }[]; canDownload: boolean }[];
  /** Já está no catálogo: baixar não precisa ir à fonte. */
  libraryId: string | null;
}

export interface ProviderSearchFilters {
  language?: 'pt' | 'en' | 'es' | 'fr' | 'de' | 'it';
  format?: BookFormat;
  fromYear?: number;
  toYear?: number;
}

export interface ProviderSearchResponse {
  items: ProviderItem[];
  hasMore: boolean;
  page: number;
  errors?: { providerId: string; providerName: string; message: string }[];
}

// ---------- chamadas ----------

export const PAGE = 30;

export const fetchLibrary = (q: string, offset = 0) => api<{ books: LibraryBook[]; total: number }>('/v1/library', { query: { q, offset, limit: PAGE } });

export const fetchLibraryBook = async (id: string) => (await api<{ book: LibraryBook }>(`/v1/library/${encodeURIComponent(id)}`)).book;

export const checkLibraryFile = (id: string) => api<void>(`/v1/library/${encodeURIComponent(id)}/file`, { method: 'HEAD' });

export const fetchProviders = () => api<{ providers: ProviderInfo[]; canImport: boolean; importPolicy: 'users' | 'admin' }>('/v1/providers');

const searchQuery = (q: string, page: number, filters: ProviderSearchFilters = {}) => ({ q, page, ...filters });

export const searchProvider = (id: string, q: string, page: number, filters: ProviderSearchFilters = {}, signal?: AbortSignal) =>
  api<ProviderSearchResponse>(`/v1/providers/${encodeURIComponent(id)}/search`, { query: searchQuery(q, page, filters), timeoutMs: 75_000, signal });

export const searchAllProviders = (q: string, page: number, filters: ProviderSearchFilters = {}) =>
  api<ProviderSearchResponse>('/v1/providers/search', { query: searchQuery(q, page, filters), timeoutMs: 75_000 });

type ImportedBook = { book: LibraryBook; created: boolean };
const importStages = {
  resolving: 'Consultando a fonte',
  downloading: 'Baixando da fonte para o servidor',
  saving: 'Salvando no catálogo',
};
type ImportStatus =
  | { state: 'working'; stage: keyof typeof importStages; queued?: boolean }
  | ({ state: 'done' } & ImportedBook)
  | { state: 'failed'; error: string; message: string };

export async function importFromProvider(id: string, ref: string, format?: BookFormat, onStage?: (label: string) => void, signal?: AbortSignal): Promise<ImportedBook> {
  const { token, url } = useServer.getState();
  if (signal?.aborted) throw new Error('Download cancelado.');
  const result = await api<ImportedBook | { jobId: string }>(`/v1/providers/${encodeURIComponent(id)}/import`, {
    method: 'POST', body: { ref, format, background: true }, timeoutMs: 240_000, signal,
  });
  // Servidores antigos respondem com o livro na própria requisição.
  if (result && 'book' in result) return result;
  if (!result?.jobId) throw new Error('O servidor não enviou o identificador da importação.');
  let deadline = Date.now() + 8 * 60_000;
  let failures = 0;
  do {
    if (signal?.aborted) throw new Error('Download cancelado.');
    await new Promise((resolve) => setTimeout(resolve, 2500));
    if (signal?.aborted) throw new Error('Download cancelado.');
    const current = useServer.getState();
    if (current.token !== token || current.url !== url) throw new Error('A sessão mudou. Tente baixar de novo.');
    let status: ImportStatus;
    try {
      status = await api<ImportStatus>(`/v1/providers/imports/${encodeURIComponent(result.jobId)}`, { timeoutMs: 8000 });
      failures = 0;
    } catch (error) {
      if (error instanceof ApiError && error.offline && ++failures < 3) {
        onStage?.('Reconectando ao servidor');
        continue;
      }
      throw error;
    }
    if (status?.state === 'done') return status;
    if (status?.state === 'failed') throw new ApiError(status.message, 502, status.error);
    if (status?.state !== 'working') throw new Error('O servidor enviou um estado de importação inválido.');
    if (status.queued) {
      // Na fila do servidor atrás de outros livros seus: o prazo só conta quando chegar a vez.
      deadline = Date.now() + 8 * 60_000;
      onStage?.('Na fila do servidor');
      continue;
    }
    onStage?.(importStages[status.stage] ?? importStages.resolving);
  } while (Date.now() < deadline);
  throw new Error('A importação passou do tempo de espera. Tente novamente.');
}

export const removeFromLibrary = (id: string) => api<{ ok: boolean }>(`/v1/library/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** Capa de um livro do catálogo, no formato de `Image` (com o login no cabeçalho). */
export const libraryCoverSource = (b: Pick<LibraryBook, 'id' | 'hasCover'>) =>
  b.hasCover ? { uri: buildUrl(`/v1/library/${encodeURIComponent(b.id)}/cover`), headers: authHeader() } : null;

export const providerCoverSource = (path: string | null) => (path ? { uri: buildUrl(path), headers: authHeader() } : null);

// ---------- no aparelho ----------

/** Chave do andamento de um download do catálogo em `useRemoteFiles().busy`. */
export const libraryKey = (libraryId: string) => `lib:${libraryId}`;

/** O livro que este aparelho já tem para um item do catálogo (baixado aqui ou vindo de outro aparelho pela sincronização). */
export const localBookOf = (libraryId: string): Book | undefined => booksSnapshot().find((b) => b.libraryId === libraryId);

async function coverThumb(libraryId: string): Promise<string | undefined> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(buildUrl(`/v1/library/${encodeURIComponent(libraryId)}/cover`), { headers: authHeader(), signal: controller.signal });
    if (!res.ok) return undefined;
    return await thumbnail(new Uint8Array(await res.arrayBuffer()), 'capa.jpg');
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}

const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const downloads = new Map<string, Promise<Book>>();

/**
 * Baixa um livro do catálogo para este aparelho e o põe na estante. Se o livro já existe aqui (por exemplo, chegou
 * de outro aparelho pela sincronização, sem o arquivo), só baixa o arquivo que faltava.
 */
export function downloadFromLibrary(entry: LibraryBook, onSaving?: () => void, signal?: AbortSignal): Promise<Book> {
  const key = libraryKey(entry.id);
  const token = useServer.getState().token;
  const pending = downloads.get(key);
  if (pending) return pending;

  const operation = saveLibraryBook(entry, token, onSaving, signal).finally(() => {
    setBusy(key, null);
    downloads.delete(key);
  });
  downloads.set(key, operation);
  return operation;
}

async function saveLibraryBook(entry: LibraryBook, token: string | null, onSaving?: () => void, outer?: AbortSignal): Promise<Book> {
  if (!token) throw new Error('Entre no servidor para baixar livros.');
  if (outer?.aborted) throw new Error('Download cancelado.');
  const existing = localBookOf(entry.id);
  if (existing && hasLocalFile(existing) && localFileOf(existing).size > 0) return existing;
  const key = libraryKey(entry.id);
  const dir = booksDir();
  const tempName = `${entry.id}.download`;
  const temp = new File(dir, tempName);
  setBusy(key, 0);
  try {
    if (temp.exists) temp.delete();
    const controller = new AbortController();
    let stalled = false;
    const stopOuter = () => controller.abort();
    outer?.addEventListener('abort', stopOuter);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        stalled = true;
        controller.abort();
      }, 60_000);
    };
    watch();
    let file: File | null;
    try {
      const task = File.createDownloadTask(buildUrl(`/v1/library/${encodeURIComponent(entry.id)}/file`), temp, {
        headers: authHeader(),
        signal: controller.signal,
        onProgress: ({ bytesWritten }) => {
          if (controller.signal.aborted) return;
          watch();
          if (entry.size > 0) setBusy(key, Math.min(1, bytesWritten / entry.size));
        },
      });
      file = await task.downloadAsync();
    } catch (error) {
      if (outer?.aborted) throw new Error('Download cancelado.');
      if (controller.signal.aborted || stalled) throw new Error('A transferência ficou sem resposta. Tente baixar novamente.');
      throw error;
    } finally {
      outer?.removeEventListener('abort', stopOuter);
      clearTimeout(timer);
    }
    if (!file) throw new Error('Download interrompido.');
    onSaving?.();
    if (file.size !== entry.size || (await file.digest('SHA-256')) !== entry.sha256) {
      throw new Error('O arquivo não veio completo. Atualize o catálogo e tente de novo.');
    }

    const meta = existing ? undefined : await readMetadata(file, entry.format);
    const thumb = meta?.thumb ?? (entry.hasCover && !existing ? await coverThumb(entry.id) : undefined);
    if (useServer.getState().token !== token) throw new Error('A sessão mudou. Tente baixar de novo.');

    if (outer?.aborted) throw new Error('Download cancelado.');
    const current = localBookOf(entry.id);
    if ((existing && (!current || current.id !== existing.id || current.uri !== existing.uri))
      || docStore.isDeleting(COLL.books, current?.id ?? `bk_${entry.id}`)) throw new Error(tNow('files.changed'));
    const [bg, fg] = COVERS[hash(entry.id) % COVERS.length];
    const book: Book = current ?? {
      id: `bk_${entry.id}`,
      title: entry.title,
      author: entry.author,
      genre: entry.genre || 'Importados',
      pages: meta?.pages ?? 0,
      read: 0,
      rating: 0,
      description: entry.description,
      cover: { bg, fg, shape: SHAPES[hash(entry.title) % SHAPES.length] },
      thumb,
      format: entry.format,
      uri: entry.filename,
      size: entry.size,
      libraryId: entry.id,
      addedAt: Date.now(),
    };
    const dest = localFileOf(book);
    if (!current && docStore.get(COLL.books, book.id)) throw new Error(tNow('files.changed'));
    if (dest.exists && dest.size > 0) {
      if (!current && await dest.digest('SHA-256') !== entry.sha256) throw new Error(tNow('files.changed'));
      if (!current && (docStore.get(COLL.books, book.id) || docStore.isDeleting(COLL.books, book.id)
        || useServer.getState().token !== token || outer?.aborted)) throw new Error(tNow('files.changed'));
    } else {
      if (dest.exists) dest.delete();
      file.moveSync(dest);
    }
    if (!current) await docStore.writeBatch([{ collection: COLL.books, doc: book }]);
    events.emit('book:file-changed', { bookId: book.id });
    return localBookOf(entry.id) ?? book;
  } finally {
    // move atualiza a URI do objeto File, então confira sempre o caminho temporário original.
    const leftover = new File(dir, tempName);
    if (leftover.exists) leftover.delete();
  }
}

/** Baixa de novo o arquivo de um livro que já está na estante e tem `libraryId` (outro aparelho, ou espaço liberado). */
export async function downloadCatalogBook(book: Book): Promise<Book> {
  if (!book.libraryId) throw new Error('Este livro não está no catálogo do servidor.');
  const token = useServer.getState().token;
  const entry = await fetchLibraryBook(book.libraryId);
  if (token !== useServer.getState().token || localBookOf(entry.id)?.id !== book.id) throw new Error(tNow('files.changed'));
  return downloadFromLibrary(entry);
}

/**
 * Publica um livro seu no catálogo: todas as pessoas do servidor passam a poder baixá-lo.
 * O arquivo vai primeiro para o seu espaço no servidor, se ainda não estiver lá.
 */
export async function publishToLibrary(book: Book): Promise<LibraryBook> {
  const token = useServer.getState().token;
  const publish = () => api<{ book: LibraryBook; created: boolean }>('/v1/library/publish', {
    method: 'POST',
    body: { bookId: book.id, title: book.title, author: book.author, description: book.description, genre: book.genre, thumb: book.thumb },
    timeoutMs: 60_000,
  });
  let r;
  try {
    r = await publish();
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404 || !hasLocalFile(book)) throw e;
    if (useServer.getState().token !== token) throw new Error('A sessão mudou. Tente publicar de novo.');
    await uploadBook(book);
    if (useServer.getState().token !== token) throw new Error('A sessão mudou. Tente publicar de novo.');
    r = await publish();
  }
  const current = docStore.get<Book>(COLL.books, book.id);
  if (current && useServer.getState().token === token) {
    await docStore.put(COLL.books, { ...current, libraryId: r.book.id });
  }
  return r.book;
}
