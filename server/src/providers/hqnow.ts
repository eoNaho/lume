import { createHash } from 'node:crypto';
import fsp from 'node:fs/promises';
import { zipSync, type Zippable } from 'fflate';
import { imageMime } from '../library/store.js';
import { NetError, assertSafeUrl, hostAllowed, readLimited, safeFetch, type NetDeps } from './net.js';
import type { Provider, ProviderBook, SearchFilters, SearchResult } from './types.js';

/**
 * HQ Now é um leitor de quadrinhos em português. A busca do site usa uma API GraphQL pública; cada
 * capítulo é uma sequência de imagens. O Lume só importa EPUB/PDF/CBZ, então o servidor baixa as
 * páginas do capítulo e monta um CBZ (zip sem compressão, porque as imagens já vêm comprimidas).
 *
 * Não há chave de conta: a fonte é pública. As imagens ficam em `static.hq-now.com` e a API em
 * `admin.hq-now.com`; todo acesso passa pela mesma porta de rede das outras fontes.
 */

const GRAPHQL_URL = 'https://admin.hq-now.com/graphql';
const API_HOST = 'admin.hq-now.com';
const IMAGE_HOSTS: readonly string[] = ['static.hq-now.com'];
const HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8',
};

const PAGE_SIZE = 30;
/** Teto de capítulos guardados por busca. O app só pede até a página 50 (1500 itens). */
const MAX_RESULTS = 2000;
const MAX_PAGES = 500;
const SERIES_BATCH = 8;
const SEARCH_CACHE_MS = 10 * 60_000;
const SEARCH_CACHE_MAX = 20;
const ENTRY_CACHE_MAX = 200;
const REQUEST_TIMEOUT_MS = 20_000;
const IMAGE_TIMEOUT_MS = 30_000;
const DOWNLOAD_TIMEOUT_MS = 180_000;
const MAX_JSON_BYTES = 8 * 1024 * 1024;
const REF = /^(\d{1,10}):(\d{1,10})$/;

interface HqSeries {
  id?: number | string;
  name?: string;
  synopsis?: string;
  publisherName?: string;
  status?: string;
  hqCover?: string;
  impressionsCount?: number | string;
  capitulos?: HqChapter[] | null;
}

interface HqChapter {
  id?: number | string;
  number?: string | number;
  name?: string;
  oneshot?: boolean;
}

interface HqChapterFull extends HqChapter {
  pictures?: HqPicture[] | null;
}

interface HqPicture {
  id?: number | string;
  pictureUrl?: string;
}

interface SearchState {
  series: HqSeries[];
  next: number;
  items: ProviderBook[];
  expiresAt: number;
}

interface Entry {
  book: ProviderBook;
  pictures: { id: number; url: string }[];
  expiresAt: number;
}

const text = (raw: unknown, max: number): string => {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
};

function idOf(raw: unknown): number | null {
  const value = typeof raw === 'number' ? raw : Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

/** As capas vêm em http; o servidor só baixa https. Só hosts de imagem da fonte entram. */
function imageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    return hostAllowed(url.hostname, IMAGE_HOSTS) ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function chapterNumber(chapter: HqChapter): number {
  const raw = text(chapter.number, 40).replace(',', '.');
  const value = Number(raw);
  return raw && Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

/** Ordena pelo número do capítulo; empate (ou especiais sem número) pelo id, que é a ordem de upload. */
function sortChapters(chapters: HqChapter[]): HqChapter[] {
  const seen = new Set<number>();
  return chapters
    .filter((chapter) => {
      const id = idOf(chapter.id);
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .sort((a, b) => {
      const na = chapterNumber(a);
      const nb = chapterNumber(b);
      if (na !== nb) return na - nb;
      return (idOf(a.id) ?? 0) - (idOf(b.id) ?? 0);
    });
}

/** Nome sem acento/caixa, para achar o título exato antes de ordenar por popularidade. */
function normalizeName(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function chapterTitle(seriesName: string, chapter: HqChapter, chapterCount: number): string {
  const name = text(chapter.name, 200);
  const number = text(chapter.number, 40);
  const numeric = number ? Number(number.replace(',', '.')) : Number.NaN;
  // Série de um capítulo só, sem título próprio ("Único"): o nome da série já diz tudo.
  if (chapterCount <= 1 && (!name || normalizeName(name) === 'unico')) return seriesName;

  // Muitas séries vêm sem nome de capítulo; nesse caso o número é o que identifica a edição.
  if (!name || /^(cap[íi]tulo|cap\.?)\s*[-\d.,]*$/i.test(name)) {
    return number ? `${seriesName} — Capítulo ${number}` : `${seriesName} — Capítulo`;
  }

  // Nome próprio: o número entra antes para a lista de capítulos ficar na ordem certa.
  if (Number.isFinite(numeric) && numeric >= 0) {
    const prefix = normalizeName(`capitulo ${number}`);
    const normalized = normalizeName(name);
    const alreadyNumbered = normalized === prefix || normalized.startsWith(`${prefix} `);
    if (!alreadyNumbered) return `${seriesName} — Capítulo ${number}: ${name}`;
  }
  return `${seriesName} — ${name}`;
}

function bookOf(series: HqSeries, chapter: HqChapter, chapterCount: number, pictures: { url: string }[] = []): ProviderBook | null {
  const seriesId = idOf(series.id);
  const chapterId = idOf(chapter.id);
  if (!seriesId || !chapterId) return null;
  const seriesName = text(series.name, 200) || 'HQ Now';
  const publisher = text(series.publisherName, 80);
  const description = text(series.synopsis, 1000);
  return {
    ref: `${seriesId}:${chapterId}`,
    title: chapterTitle(seriesName, chapter, chapterCount),
    // O HQ Now não informa roteirista/desenhista; a editora é a informação de crédito disponível.
    author: publisher,
    language: 'pt',
    genre: publisher || 'Quadrinhos',
    description: description || undefined,
    cover: imageUrl(series.hqCover) ?? pictures[0]?.url,
    files: [{ format: 'cbz' }],
    canDownload: true,
  };
}

function parseRef(ref: string): { hqId: number; chapterId: number } | null {
  const match = REF.exec(ref);
  if (!match) return null;
  const hqId = Number(match[1]);
  const chapterId = Number(match[2]);
  return Number.isSafeInteger(hqId) && hqId > 0 && Number.isSafeInteger(chapterId) && chapterId > 0
    ? { hqId, chapterId }
    : null;
}

function networkError(error: unknown): NetError {
  const name = (error as { name?: string })?.name;
  return new NetError(
    name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network',
    'Não consegui falar com o HQ Now.',
  );
}

function imageExt(mime: string): string {
  if (mime === 'image/png') return '.png';
  if (mime === 'image/gif') return '.gif';
  if (mime === 'image/webp') return '.webp';
  return '.jpg';
}

export function hqnowProvider(deps: NetDeps = {}): Provider {
  const doFetch = deps.fetchImpl ?? fetch;
  const searches = new Map<string, SearchState>();
  const entries = new Map<string, Entry>();

  const graphql = async <T>(query: string, variables: Record<string, unknown>): Promise<T> => {
    await assertSafeUrl(GRAPHQL_URL, { hosts: [API_HOST], allowPrivate: false }, deps);
    let res: Response;
    try {
      res = await doFetch(GRAPHQL_URL, {
        method: 'POST',
        redirect: 'manual',
        headers: { ...HEADERS, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw networkError(error);
    }
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      throw new NetError('http', `O HQ Now respondeu ${res.status}.`, res.status);
    }
    const body = await readLimited(res, MAX_JSON_BYTES);
    let payload: { data?: unknown; errors?: { message?: unknown }[] };
    try {
      payload = JSON.parse(body.toString('utf8')) as typeof payload;
    } catch {
      throw new NetError('type', 'O HQ Now respondeu algo que não é JSON.');
    }
    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      const detail = typeof payload.errors[0]?.message === 'string' ? payload.errors[0].message : '';
      throw new NetError('network', detail ? `O HQ Now recusou o pedido: ${detail.slice(0, 160)}` : 'O HQ Now recusou o pedido.');
    }
    if (!payload.data || typeof payload.data !== 'object') {
      throw new NetError('type', 'O HQ Now respondeu sem dados.');
    }
    return payload.data as T;
  };

  const loadSeries = async (term: string): Promise<SearchState> => {
    const data = await graphql<{ getHqsByName?: HqSeries[] | null }>(
      `query($name: String!) {
        getHqsByName(name: $name) { id name synopsis publisherName status hqCover impressionsCount }
      }`,
      { name: term },
    );
    const raw = Array.isArray(data.getHqsByName) ? data.getHqsByName : [];
    const wanted = normalizeName(term);
    const views = (item: HqSeries) => {
      const value = Number(item.impressionsCount);
      return Number.isFinite(value) && value > 0 ? value : 0;
    };
    const series = raw
      .filter((item) => idOf(item.id) && text(item.name, 200))
      .sort((a, b) => {
        const exactA = normalizeName(text(a.name, 200)) === wanted;
        const exactB = normalizeName(text(b.name, 200)) === wanted;
        if (exactA !== exactB) return exactA ? -1 : 1;
        const popularity = views(b) - views(a);
        if (popularity !== 0) return popularity;
        return text(a.name, 200).localeCompare(text(b.name, 200));
      });
    return { series, next: 0, items: [], expiresAt: Date.now() + SEARCH_CACHE_MS };
  };

  /**
   * Busca capa, sinopse e capítulos de um lote de séries numa única requisição (aliases do GraphQL).
   * A busca por nome não devolve a capa; o `getHqsById` devolve.
   */
  const loadDetails = async (batch: HqSeries[]): Promise<(HqSeries | null)[]> => {
    const declarations = batch.map((_, index) => `$id${index}: Int!`).join(', ');
    const fields = batch
      .map(
        (_, index) =>
          `s${index}: getHqsById(id: $id${index}) { id name synopsis publisherName status hqCover impressionsCount capitulos { id number name oneshot } }`,
      )
      .join('\n');
    const variables: Record<string, unknown> = {};
    batch.forEach((series, index) => {
      variables[`id${index}`] = idOf(series.id);
    });
    const data = await graphql<Record<string, HqSeries[] | null>>(`query(${declarations}) {\n${fields}\n}`, variables);
    return batch.map((_, index) => {
      const list = data[`s${index}`];
      return Array.isArray(list) ? list[0] ?? null : null;
    });
  };

  const ensureItems = async (state: SearchState, wanted: number): Promise<void> => {
    while (state.items.length < wanted && state.items.length < MAX_RESULTS && state.next < state.series.length) {
      const batch = state.series.slice(state.next, state.next + SERIES_BATCH);
      const details = await loadDetails(batch);
      batch.forEach((series, index) => {
        const full = details[index] ?? series;
        const chapters = sortChapters(Array.isArray(full.capitulos) ? full.capitulos : []);
        for (const chapter of chapters) {
          if (state.items.length >= MAX_RESULTS) break;
          const book = bookOf(full, chapter, chapters.length);
          if (book) state.items.push(book);
        }
      });
      state.next += batch.length;
    }
  };

  const pruneSearches = () => {
    for (const [key, state] of searches) if (state.expiresAt <= Date.now()) searches.delete(key);
    while (searches.size > SEARCH_CACHE_MAX) searches.delete(searches.keys().next().value!);
  };

  const pruneEntries = () => {
    for (const [ref, entry] of entries) if (entry.expiresAt <= Date.now()) entries.delete(ref);
    while (entries.size > ENTRY_CACHE_MAX) entries.delete(entries.keys().next().value!);
  };

  const fetchEntry = async ({ hqId, chapterId }: { hqId: number; chapterId: number }): Promise<Entry> => {
    const data = await graphql<{ hq?: HqSeries[] | null; chapter?: HqChapterFull | null }>(
      `query($hqId: Int!, $chapterId: Int!) {
        hq: getHqsById(id: $hqId) {
          id name synopsis publisherName status hqCover
          capitulos { id number name oneshot }
        }
        chapter: getChapterById(chapterId: $chapterId) {
          id name number oneshot
          pictures { id pictureUrl }
        }
      }`,
      { hqId, chapterId },
    );
    const hqList = Array.isArray(data.hq) ? data.hq : [];
    const series = hqList.find((item) => idOf(item.id) === hqId);
    const chapter = data.chapter;
    if (!series || !chapter || idOf(chapter.id) !== chapterId) {
      throw new NetError('no_file', 'Capítulo não encontrado no HQ Now.');
    }
    const chapters = sortChapters(Array.isArray(series.capitulos) ? series.capitulos : []);
    if (!chapters.some((item) => idOf(item.id) === chapterId)) {
      throw new NetError('no_file', 'Esse capítulo não pertence à série indicada.');
    }

    const pictures: { id: number; url: string }[] = [];
    const seen = new Set<string>();
    for (const picture of Array.isArray(chapter.pictures) ? chapter.pictures : []) {
      const id = idOf(picture.id);
      const url = imageUrl(picture.pictureUrl);
      if (!id || !url || seen.has(url)) continue;
      seen.add(url);
      pictures.push({ id, url });
    }
    pictures.sort((a, b) => a.id - b.id);
    if (pictures.length > MAX_PAGES) {
      throw new NetError('too_big', 'Este capítulo tem páginas demais para importar.');
    }

    const book = bookOf(series, chapter, chapters.length, pictures);
    if (!book) throw new NetError('no_file', 'Capítulo não encontrado no HQ Now.');
    return { book, pictures, expiresAt: Date.now() + SEARCH_CACHE_MS };
  };

  return {
    id: 'hqnow',
    name: 'HQ Now',
    description: 'Quadrinhos em português. O servidor baixa as páginas do capítulo e monta um CBZ para o catálogo.',
    kind: 'builtin',
    hosts: [API_HOST, ...IMAGE_HOSTS],
    allowPrivate: false,

    async search(query, page, filters: SearchFilters = {}): Promise<SearchResult> {
      const term = query.trim();
      if (!term) return { items: [], hasMore: false };
      // A fonte só tem português e CBZ; pedir outro idioma/formato não deve devolver resultados falsos.
      if (filters.format && filters.format !== 'cbz') return { items: [], hasMore: false };
      if (filters.language && filters.language !== 'pt') return { items: [], hasMore: false };

      const key = term.toLowerCase();
      let state = searches.get(key);
      if (!state || state.expiresAt <= Date.now()) {
        state = await loadSeries(term);
        searches.set(key, state);
        pruneSearches();
      }

      const start = (page - 1) * PAGE_SIZE;
      const end = start + PAGE_SIZE;
      await ensureItems(state, end);
      const items = state.items.slice(start, end);
      const hasMore =
        state.items.length > end ||
        (state.items.length < MAX_RESULTS && state.next < state.series.length);
      return { items, hasMore };
    },

    async resolve(ref) {
      const parsed = parseRef(ref);
      if (!parsed) throw new NetError('no_file', 'Identificador de capítulo inválido.');
      const cached = entries.get(ref);
      if (cached && cached.expiresAt > Date.now()) return cached.book;
      const entry = await fetchEntry(parsed);
      entries.set(ref, entry);
      pruneEntries();
      return entry.book;
    },

    async download(ref, format, destination, maxBytes) {
      if (format !== 'cbz') throw new NetError('no_file', 'O HQ Now só oferece capítulos em CBZ.');
      const parsed = parseRef(ref);
      if (!parsed) throw new NetError('no_file', 'Identificador de capítulo inválido.');

      let entry = entries.get(ref);
      if (!entry || entry.expiresAt <= Date.now()) {
        entry = await fetchEntry(parsed);
        entries.set(ref, entry);
        pruneEntries();
      }
      if (entry.pictures.length === 0) throw new NetError('no_file', 'Este capítulo não tem páginas.');

      const deadline = Date.now() + DOWNLOAD_TIMEOUT_MS;
      const files: Zippable = {};
      let total = 0;
      for (let index = 0; index < entry.pictures.length; index++) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw new NetError('timeout', 'O download do HQ Now demorou demais. Tente novamente.');
        const { res } = await safeFetch(
          entry.pictures[index].url,
          { hosts: IMAGE_HOSTS, allowPrivate: false, timeoutMs: Math.min(IMAGE_TIMEOUT_MS, remaining) },
          deps,
        );
        const declared = Number(res.headers.get('content-length'));
        if (Number.isFinite(declared) && declared > 0 && total + declared > maxBytes) {
          res.body?.cancel().catch(() => {});
          throw new NetError('too_big', 'O capítulo excede o limite de importação deste servidor.');
        }
        const bytes = await readLimited(res, maxBytes - total);
        if (bytes.length === 0) throw new NetError('no_file', 'O HQ Now não entregou uma página.');
        const mime = imageMime(bytes);
        if (!mime) throw new NetError('no_file', 'O HQ Now não entregou uma imagem válida.');
        total += bytes.length;
        if (total > maxBytes) throw new NetError('too_big', 'O capítulo excede o limite de importação deste servidor.');
        files[`${String(index + 1).padStart(3, '0')}${imageExt(mime)}`] = [bytes, { level: 0 }];
      }

      const zip = zipSync(files);
      if (zip.length > maxBytes) throw new NetError('too_big', 'O capítulo excede o limite de importação deste servidor.');
      await fsp.writeFile(destination, zip);
      return { format: 'cbz', size: zip.length, sha256: createHash('sha256').update(zip).digest('hex') };
    },
  };
}
