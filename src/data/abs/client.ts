import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { uid } from '@/core/date';
import { thumbnail } from '../books/metadata';
import { importDownloaded, type ImportResult } from '../server/files';
import {
  filesToImport,
  normalizeAbsUrl,
  parseItem,
  parseItemList,
  parseLibraries,
  parseProgress,
  safeName,
  type AbsItem,
  type AbsItemSummary,
  type AbsLibrary,
  type AbsProgress,
} from './parse';

/**
 * Cliente do Audiobookshelf da pessoa: endereço e chave de API (criada no ABS em Ajustes → Usuários → Chaves de API)
 * no armazenamento seguro do aparelho. Só leitura: lista, busca e baixa para importar na estante; nada é enviado
 * ao ABS além dos pedidos. O app fala direto com o ABS (o servidor Lume não entra).
 */

const KEY = 'lume.abs';
const PAGE = 30;

interface AbsState {
  loaded: boolean;
  url: string;
  key: string | null;
}

export const useAbs = create<AbsState>(() => ({ loaded: false, url: '', key: null }));

export async function loadAbs(): Promise<void> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const saved = raw ? (JSON.parse(raw) as { url?: string; key?: string }) : null;
    useAbs.setState({ loaded: true, url: saved?.url ?? '', key: saved?.key ?? null });
  } catch {
    useAbs.setState({ loaded: true, url: '', key: null });
  }
}

const headers = (key = useAbs.getState().key) => (key ? { Authorization: `Bearer ${key}` } : ({} as Record<string, string>));

function endpoint(path: string, query: Record<string, string | number> = {}, base = useAbs.getState().url) {
  const qs = Object.entries(query)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${base}/api${path}${qs ? `?${qs}` : ''}`;
}

async function absGet(path: string, query?: Record<string, string | number>, conn?: { url: string; key: string }): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(endpoint(path, query, conn?.url), { headers: headers(conn?.key), signal: controller.signal });
  } catch {
    throw new Error('Não deu para falar com o Audiobookshelf. Confira o endereço e se o aparelho está na mesma rede (ou na VPN).');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) throw new Error('O Audiobookshelf recusou a chave. Crie uma nova em Ajustes → Usuários → Chaves de API.');
  if (res.status === 404) throw new Error('Não encontrado no Audiobookshelf.');
  if (!res.ok) throw new Error(`O Audiobookshelf respondeu com erro (${res.status}).`);
  try {
    return await res.json();
  } catch {
    throw new Error('Esse endereço não parece ser um Audiobookshelf.');
  }
}

/** Testa e guarda a conexão. Devolve as bibliotecas de livros. */
export async function connectAbs(rawUrl: string, rawKey: string): Promise<AbsLibrary[]> {
  const url = normalizeAbsUrl(rawUrl);
  const key = rawKey.trim();
  if (!url) throw new Error('Endereço inválido. Ex.: http://192.168.0.10:13378');
  if (!key) throw new Error('Cole a chave de API do Audiobookshelf.');
  const libraries = parseLibraries(await absGet('/libraries', undefined, { url, key }));
  await SecureStore.setItemAsync(KEY, JSON.stringify({ url, key }));
  useAbs.setState({ loaded: true, url, key });
  return libraries;
}

export async function disconnectAbs(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
  useAbs.setState({ url: '', key: null });
}

export const listAbsLibraries = async () => parseLibraries(await absGet('/libraries'));

/** Uma página da biblioteca (por título) ou a busca, quando há texto. */
export async function listAbsItems(libraryId: string, query: string, page: number): Promise<{ items: AbsItemSummary[]; hasMore: boolean }> {
  const lib = encodeURIComponent(libraryId);
  if (query.trim()) {
    const r = parseItemList(await absGet(`/libraries/${lib}/search`, { q: query.trim(), limit: PAGE }));
    return { items: r.items, hasMore: false };
  }
  const r = parseItemList(await absGet(`/libraries/${lib}/items`, { limit: PAGE, page, sort: 'media.metadata.title', minified: 1 }));
  return { items: r.items, hasMore: (page + 1) * PAGE < r.total };
}

export async function getAbsItem(id: string): Promise<AbsItem> {
  const item = parseItem(await absGet(`/items/${encodeURIComponent(id)}`, { expanded: 1 }));
  if (!item) throw new Error('O Audiobookshelf devolveu um item sem título.');
  return item;
}

/** Capa no formato de `Image` (com a chave no cabeçalho). */
export const absCoverSource = (itemId: string) => ({ uri: endpoint(`/items/${encodeURIComponent(itemId)}/cover`, { width: 240, format: 'jpeg' }), headers: headers() });

async function coverThumb(itemId: string): Promise<string | undefined> {
  try {
    const res = await fetch(absCoverSource(itemId).uri, { headers: headers() });
    if (!res.ok) return undefined;
    return await thumbnail(new Uint8Array(await res.arrayBuffer()), 'capa.jpg');
  } catch {
    return undefined;
  }
}

/**
 * Baixa o item (todas as faixas de áudio; sem áudio, o e-book) para o cache e importa na estante com os metadados
 * do ABS: narrador, série, capítulos, sinopse e capa. `onProgress` recebe 0..1.
 */
export async function importAbsItem(itemId: string, onProgress?: (fraction: number) => void): Promise<ImportResult> {
  const item = await getAbsItem(itemId);
  const plan = filesToImport(item);
  if (!plan) throw new Error('Este item não tem áudio nem e-book para baixar.');
  const total = plan.files.reduce((n, f) => n + (f.size ?? 0), 0);
  let done = 0;
  const downloaded: { uri: string; name: string; size: number }[] = [];
  try {
    for (const [i, f] of plan.files.entries()) {
      // a ordem do ABS vale: o número na frente mantém as faixas em ordem mesmo com nomes estranhos
      const name = plan.files.length > 1 ? `${String(i + 1).padStart(3, '0')} ${safeName(f.name)}` : safeName(f.name);
      const dest = new File(Paths.cache, `abs-${uid('dl')}-${i}.${f.ext || 'bin'}`);
      const task = File.createDownloadTask(endpoint(`/items/${encodeURIComponent(item.id)}/file/${encodeURIComponent(f.ino)}/download`), dest, {
        headers: headers(),
        onProgress: (p: { bytesWritten: number; totalBytes: number }) =>
          onProgress?.(total ? Math.min(1, (done + p.bytesWritten) / total) : (i + (p.totalBytes ? p.bytesWritten / p.totalBytes : 0)) / plan.files.length),
      });
      if (!(await task.downloadAsync())) throw new Error('Download interrompido.');
      done += f.size ?? dest.size;
      downloaded.push({ uri: dest.uri, name, size: dest.size });
    }
  } catch (e) {
    for (const d of downloaded) {
      try {
        new File(d.uri).delete();
      } catch {
        /* a cópia temporária já não existe */
      }
    }
    throw e;
  }
  return importDownloaded(downloaded, {
    title: item.title,
    author: item.author || undefined,
    narrator: item.narrator,
    series: item.series,
    seriesIndex: item.seriesIndex,
    year: item.year,
    language: item.language,
    description: item.description,
    genre: plan.kind === 'audio' ? undefined : item.genre,
    thumb: await coverThumb(item.id),
    chapters: item.chapters,
    absId: item.id,
  });
}

/** Posição do livro no ABS; `null` se o servidor ainda não tem progresso desse item. */
export async function getAbsProgress(itemId: string): Promise<AbsProgress | null> {
  const res = await fetch(endpoint(`/me/progress/${encodeURIComponent(itemId)}`), { headers: headers() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`O Audiobookshelf respondeu com erro (${res.status}).`);
  return parseProgress(await res.json());
}

/** Envia a posição para o ABS (`PATCH /api/me/progress/:id`). */
export async function putAbsProgress(itemId: string, currentTime: number, duration: number, finished: boolean): Promise<void> {
  const res = await fetch(endpoint(`/me/progress/${encodeURIComponent(itemId)}`), {
    method: 'PATCH',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentTime, duration, progress: duration > 0 ? Math.min(1, currentTime / duration) : 0, isFinished: finished }),
  });
  if (!res.ok) throw new Error(`O Audiobookshelf respondeu com erro (${res.status}).`);
}
