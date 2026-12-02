import { coverUrl as openLibraryCoverUrl } from '@/data/books/openLibrary';
import { docStore } from '@/data/docStore';
import { fetchLibrary, libraryCoverSource } from '@/data/server/library';
import { LruAssetCache } from '@/visual-engine/cache/assetCache';
import { normalizeGenre, resolveGenreStyle } from '@/visual-engine/generators/seed';
import { CURATED_TOPICS, GENRE_SUBJECT_MAP } from './catalog';
import { rankRecommendations } from './profile';
import type { DiscoverFeedMode, RecommendedBook, TasteProfile } from './types';

interface OpenLibraryDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  number_of_pages_median?: number;
  isbn?: string[];
  subject?: string[];
  first_sentence?: string[] | string;
  ratings_average?: number;
}

const FIELDS =
  'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,isbn,subject,first_sentence,ratings_average';

const FEED_CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutos em memória
const feedCache = new LruAssetCache<{ at: number; items: RecommendedBook[] }>(4 * 1024 * 1024);
const synopsisCache = new Map<string, string>();
const PERSISTED_FEED = 'discover.feed.v1';
let offlineWrite = Promise.resolve();

async function readOfflineFeed(key: string, freshOnly = false): Promise<RecommendedBook[]> {
  try {
    const saved = JSON.parse((await docStore.getMeta(PERSISTED_FEED)) ?? '{}') as Record<string, { at: number; items: RecommendedBook[] }>;
    const entry = saved[key];
    if (freshOnly && (!entry || Date.now() - entry.at >= FEED_CACHE_TTL_MS)) return [];
    const items = entry?.items;
    return Array.isArray(items) ? items.filter((item) => item && typeof item.title === 'string' && typeof item.author === 'string') : [];
  } catch {
    return [];
  }
}

async function saveOfflineFeed(key: string, items: RecommendedBook[]) {
  const task = offlineWrite.then(() => writeOfflineFeed(key, items));
  offlineWrite = task.catch(() => {});
  return task;
}

async function writeOfflineFeed(key: string, items: RecommendedBook[]) {
  try {
    // Capas privadas podem conter credenciais; guarde apenas recomendações públicas.
    const publicItems = items.filter((item) => item.source === 'openlibrary').map(({ coverHeaders, ...item }) => item);
    if (!publicItems.length) return;
    const current = JSON.parse((await docStore.getMeta(PERSISTED_FEED)) ?? '{}') as Record<string, { at: number; items: RecommendedBook[] }>;
    const entries = Object.entries(current).filter(([k]) => k !== key).slice(-11);
    await docStore.setMeta(PERSISTED_FEED, JSON.stringify(Object.fromEntries([...entries, [key, { at: Date.now(), items: publicItems }]])));
  } catch {
    // A recomendação obtida pela rede continua utilizável se o disco falhar.
  }
}

type RawCandidate = Omit<RecommendedBook, 'score' | 'reason'> & { reason?: string };

function pickIsbn(isbns?: string[]): string | undefined {
  if (!Array.isArray(isbns)) return undefined;
  return isbns.find((x) => /^\d{13}$/.test(x)) ?? isbns.find((x) => /^\d{9}[\dXx]$/.test(x));
}

function pickFirstSentence(fs?: string[] | string): string | undefined {
  const raw = Array.isArray(fs) ? fs[0] : fs;
  if (!raw || typeof raw !== 'string') return undefined;
  const clean = raw.replace(/\s+/g, ' ').trim();
  return clean.length > 18 ? clean.slice(0, 260) : undefined;
}

export function mapOpenLibraryDoc(
  doc: OpenLibraryDoc,
  fallbackGenreId: string,
  reason?: string,
): RawCandidate | null {
  const title = doc.title?.trim();
  if (!title) return null;
  const author = doc.author_name?.[0]?.trim() || 'Autor desconhecido';
  const workKey = doc.key?.startsWith('/works/') ? doc.key : undefined;
  const id = workKey ? `ol:${workKey}` : `ol:${title.toLowerCase()}:${author.toLowerCase()}`;

  const matchedSubject = (doc.subject ?? []).find((s) => {
    const nid = normalizeGenre(s);
    return nid in GENRE_SUBJECT_MAP;
  });
  const genreId = matchedSubject ? normalizeGenre(matchedSubject) : fallbackGenreId;
  const genreLabel = resolveGenreStyle(genreId).label;

  return {
    id,
    source: 'openlibrary',
    workKey,
    isbn: pickIsbn(doc.isbn),
    title,
    author,
    genre: genreLabel,
    genreId,
    year: doc.first_publish_year && doc.first_publish_year > 1400 ? doc.first_publish_year : undefined,
    pages: doc.number_of_pages_median && doc.number_of_pages_median > 10 ? Math.round(doc.number_of_pages_median) : undefined,
    rating: doc.ratings_average && doc.ratings_average > 0 ? Math.round(doc.ratings_average * 10) / 10 : undefined,
    description: pickFirstSentence(doc.first_sentence),
    coverUrl: doc.cover_i && doc.cover_i > 0 ? openLibraryCoverUrl(doc.cover_i) : undefined,
    reason,
  };
}

async function queryOpenLibrary(
  params: Record<string, string>,
  fallbackGenreId: string,
  reason?: string,
  signal?: AbortSignal,
): Promise<RawCandidate[]> {
  const qs = new URLSearchParams({ ...params, fields: FIELDS });
  const url = `https://openlibrary.org/search.json?${qs.toString()}`;
  const res = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Open Library retornou HTTP ${res.status}`);
  const json = (await res.json()) as { docs?: OpenLibraryDoc[] };
  const docs = Array.isArray(json.docs) ? json.docs : [];
  const mapped: RawCandidate[] = [];
  for (const doc of docs) {
    // Dá prioridade forte a obras que têm capa real
    if (!doc.cover_i && mapped.length >= 6) continue;
    const item = mapOpenLibraryDoc(doc, fallbackGenreId, reason);
    if (item) mapped.push(item);
  }
  return mapped;
}

export interface FetchDiscoverParams {
  mode: DiscoverFeedMode;
  profile: TasteProfile;
  genreId?: string;
  curatedId?: string;
  query?: string;
  serverConnected?: boolean;
  forceRefresh?: boolean;
  signal?: AbortSignal;
}

/**
 * Busca recomendações reais de NOVOS livros (que o usuário ainda não possui):
 * - Open Library (gratuita, sem chave, capas reais)
 * - Catálogo do servidor Lume (quando conectado, apenas livros ainda não baixados)
 * - Filtragem, pontuação por perfil de leitura e diversidade de autores
 */
export async function fetchDiscoverRecommendations(
  params: FetchDiscoverParams,
): Promise<RecommendedBook[]> {
  const { mode, profile, genreId, curatedId, query, serverConnected, forceRefresh, signal } = params;
  const cleanQuery = query?.trim() ?? '';
  const profileSig = [
    profile.topGenres.slice(0, 2).map((g) => g.genreId).join(','),
    profile.topAuthors.slice(0, 1).map((a) => a.author).join(','),
    profile.ownedTitles.size,
    profile.dismissedIds.size,
  ].join('|');

  const cacheKey = `disc|${mode}|${genreId ?? ''}|${curatedId ?? ''}|${cleanQuery.toLowerCase()}|${serverConnected ? 'srv' : 'loc'}|${profileSig}`;
  const offlineKey = `disc|${mode}|${genreId ?? ''}|${curatedId ?? ''}|${cleanQuery.toLowerCase()}`;
  if (!forceRefresh) {
    const cached = feedCache.get(cacheKey);
    if (cached && Date.now() - cached.at < FEED_CACHE_TTL_MS) {
      return rankRecommendations(cached.items, profile, mode, 18);
    }
    const offline = await readOfflineFeed(offlineKey, true);
    if (offline.length && !serverConnected) return rankRecommendations(offline, profile, mode, 18);
  }

  const jobs: Array<Promise<RawCandidate[]>> = [];

  if (cleanQuery.length >= 2) {
    // Busca livre de novos livros
    jobs.push(
      queryOpenLibrary(
        { q: cleanQuery, limit: '16' },
        genreId ?? 'ficcao',
        undefined,
        signal,
      ),
    );
  } else if (curatedId) {
    const topic = CURATED_TOPICS.find((t) => t.id === curatedId);
    if (topic) {
      jobs.push(
        queryOpenLibrary(
          { subject: topic.subject, sort: 'readinglog', limit: '16' },
          topic.fallbackGenreId,
          `Curadoria: ${topic.title}`,
          signal,
        ),
      );
    }
  } else if (genreId) {
    const info = GENRE_SUBJECT_MAP[genreId] ?? { subject: genreId, label: resolveGenreStyle(genreId).label };
    const sort = mode === 'newest' ? 'new' : 'readinglog';
    jobs.push(
      queryOpenLibrary(
        { subject: info.subject, sort, limit: '18' },
        genreId,
        mode === 'newest' ? `Novidade em ${info.label}` : `Destaque em ${info.label}`,
        signal,
      ),
    );
  } else if (mode === 'newest') {
    const primaryGenre = profile.topGenres[0]?.genreId ?? 'ficcao';
    const info = GENRE_SUBJECT_MAP[primaryGenre] ?? GENRE_SUBJECT_MAP.ficcao;
    const year = new Date().getFullYear();
    jobs.push(
      queryOpenLibrary(
        {
          q: `subject:${info.subject} first_publish_year:[${year - 3} TO ${year}]`,
          sort: 'readinglog',
          limit: '16',
        },
        primaryGenre,
        undefined,
        signal,
      ),
    );
    jobs.push(
      queryOpenLibrary(
        {
          q: `subject:fiction first_publish_year:[${year - 2} TO ${year}]`,
          sort: 'readinglog',
          limit: '12',
        },
        'ficcao',
        undefined,
        signal,
      ),
    );
  } else if (mode === 'topRated') {
    jobs.push(
      queryOpenLibrary(
        { subject: 'fiction', language: 'por', sort: 'readinglog', limit: '14' },
        'ficcao',
        undefined,
        signal,
      ),
    );
    jobs.push(
      queryOpenLibrary(
        { subject: 'classics', language: 'por', sort: 'readinglog', limit: '10' },
        'classicos',
        undefined,
        signal,
      ),
    );
  } else {
    // Modo "Para você": recomenda com base nos gêneros e autores favoritos do usuário
    const preferredGenres =
      profile.topGenres.length > 0
        ? profile.topGenres.slice(0, 2).map((g) => g.genreId)
        : ['romance', 'ficcao'];

    for (const gid of preferredGenres) {
      const info = GENRE_SUBJECT_MAP[gid] ?? GENRE_SUBJECT_MAP.ficcao;
      jobs.push(
        queryOpenLibrary(
          { subject: info.subject, language: 'por', sort: 'readinglog', limit: '12' },
          gid,
          profile.hasHistory ? `Porque você lê ${info.label}` : `Sugestão em ${info.label}`,
          signal,
        ),
      );
    }

    // Se houver um autor favorito na estante, busca outras obras do mesmo autor que ainda não leu!
    if (profile.topAuthors[0]) {
      const fav = profile.topAuthors[0].author;
      jobs.push(
        queryOpenLibrary(
          { author: fav, sort: 'readinglog', limit: '8' },
          preferredGenres[0] ?? 'ficcao',
          `Mais de ${fav}`,
          signal,
        ),
      );
    }
  }

  // Também inclui livros do catálogo do servidor Lume ainda não baixados (quando conectado)
  if (serverConnected && !curatedId) {
    jobs.push(
      fetchLibrary(cleanQuery, 0)
        .then((res) =>
          res.books.slice(0, 12).map((entry): RawCandidate => {
            const coverSrc = libraryCoverSource(entry);
            const gid = normalizeGenre(entry.genre || 'ficcao');
            return {
              id: `srv:${entry.id}`,
              source: 'server',
              serverLibraryId: entry.id,
              title: entry.title,
              author: entry.author || 'Autor desconhecido',
              genre: resolveGenreStyle(gid).label,
              genreId: gid,
              description: entry.description?.trim() || undefined,
              coverUrl: coverSrc?.uri,
              coverHeaders: coverSrc?.headers,
              reason: 'Disponível no catálogo do servidor',
            };
          }),
        )
        .catch(() => []),
    );
  }

  const settled = await Promise.allSettled(jobs);
  const allCandidates: RawCandidate[] = [];
  let succeededCount = 0;
  let lastError: unknown = null;

  for (const r of settled) {
    if (r.status === 'fulfilled') {
      succeededCount += 1;
      allCandidates.push(...r.value);
    } else {
      lastError = r.reason;
    }
  }

  if ((!succeededCount || !allCandidates.length) && lastError && !signal?.aborted) {
    const offline = await readOfflineFeed(offlineKey);
    if (offline.length) return rankRecommendations(offline, profile, mode, 18);
  }
  if (succeededCount === 0 && lastError) {
    throw lastError instanceof Error ? lastError : new Error('Não foi possível carregar recomendações.');
  }

  const ranked = rankRecommendations(allCandidates, profile, mode, 18);
  feedCache.set(cacheKey, { at: Date.now(), items: ranked }, Math.max(1024, ranked.length * 512));
  await saveOfflineFeed(offlineKey, ranked);
  return ranked;
}

/**
 * Busca a sinopse completa da obra na Open Library sob demanda ao abrir o detalhe do livro recomendado.
 */
export async function fetchWorkSynopsis(workKey: string, signal?: AbortSignal): Promise<string | null> {
  if (!workKey.startsWith('/works/')) return null;
  const cached = synopsisCache.get(workKey);
  if (cached) return cached;

  try {
    const res = await fetch(`https://openlibrary.org${workKey}.json`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { description?: string | { value?: string } };
    const raw = typeof json.description === 'string' ? json.description : json.description?.value;
    if (!raw || typeof raw !== 'string') return null;
    const clean = raw
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\r?\n\s*\r?\n/g, '\n\n')
      .trim()
      .slice(0, 900);
    if (clean) synopsisCache.set(workKey, clean);
    return clean || null;
  } catch {
    return null;
  }
}

export function clearDiscoverCache(): void {
  feedCache.clear();
}

/**
 * Busca recomendações relacionadas a um livro específico da estante ("Porque você leu [Livro X]"):
 * combina outras obras do mesmo autor e clássicos/destaques do mesmo gênero, filtrando o que já possui.
 */
export async function fetchBecauseYouRead(
  anchor: { id: string; title: string; author: string; genre: string },
  profile: TasteProfile,
  signal?: AbortSignal,
): Promise<RecommendedBook[]> {
  const genreId = normalizeGenre(anchor.genre || 'ficcao');
  const info = GENRE_SUBJECT_MAP[genreId] ?? GENRE_SUBJECT_MAP.ficcao;
  const cacheKey = `byr|${anchor.id}|${profile.ownedTitles.size}|${profile.dismissedIds.size}`;
  const cached = feedCache.get(cacheKey);
  if (cached && Date.now() - cached.at < FEED_CACHE_TTL_MS) {
    return cached.items;
  }

  const reason = `Porque você leu “${anchor.title}”`;
  const jobs: Array<Promise<RawCandidate[]>> = [
    queryOpenLibrary({ subject: info.subject, sort: 'readinglog', limit: '12' }, genreId, reason, signal),
  ];

  const cleanAuthor = anchor.author.trim();
  if (cleanAuthor && cleanAuthor.toLowerCase() !== 'autor desconhecido') {
    jobs.push(queryOpenLibrary({ author: cleanAuthor, sort: 'readinglog', limit: '8' }, genreId, reason, signal));
  }

  const settled = await Promise.allSettled(jobs);
  const candidates = settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  const ranked = rankRecommendations(candidates, profile, 'forYou', 10);
  feedCache.set(cacheKey, { at: Date.now(), items: ranked }, Math.max(1024, ranked.length * 512));
  return ranked;
}

/**
 * Busca mais obras de um autor favorito ainda não presentes na estante ("Mais de [Autor]").
 */
export async function fetchMoreByAuthor(
  author: string,
  genreId: string,
  profile: TasteProfile,
  signal?: AbortSignal,
): Promise<RecommendedBook[]> {
  const cleanAuthor = author.trim();
  if (!cleanAuthor) return [];
  const cacheKey = `author|${cleanAuthor.toLowerCase()}|${profile.ownedTitles.size}|${profile.dismissedIds.size}`;
  const cached = feedCache.get(cacheKey);
  if (cached && Date.now() - cached.at < FEED_CACHE_TTL_MS) {
    return cached.items;
  }

  const candidates = await queryOpenLibrary(
    { author: cleanAuthor, sort: 'readinglog', limit: '14' },
    genreId,
    `Mais de ${cleanAuthor}`,
    signal,
  );
  const ranked = rankRecommendations(candidates, profile, 'forYou', 10);
  feedCache.set(cacheKey, { at: Date.now(), items: ranked }, Math.max(1024, ranked.length * 512));
  return ranked;
}

/**
 * Busca outros volumes de uma série já iniciada na estante ("Continue a série [Série]").
 */
export async function fetchSeriesNext(
  target: { series: string; author: string; genre: string },
  profile: TasteProfile,
  signal?: AbortSignal,
): Promise<RecommendedBook[]> {
  const genreId = normalizeGenre(target.genre || 'ficcao');
  const cacheKey = `series|${target.series.toLowerCase()}|${profile.ownedTitles.size}|${profile.dismissedIds.size}`;
  const cached = feedCache.get(cacheKey);
  if (cached && Date.now() - cached.at < FEED_CACHE_TTL_MS) {
    return cached.items;
  }

  const query = target.author ? `${target.series} ${target.author.split(/\s+/).at(-1) ?? ''}`.trim() : target.series;
  const candidates = await queryOpenLibrary(
    { q: query, sort: 'readinglog', limit: '12' },
    genreId,
    `Série ${target.series}`,
    signal,
  );
  const ranked = rankRecommendations(candidates, profile, 'forYou', 8);
  feedCache.set(cacheKey, { at: Date.now(), items: ranked }, Math.max(1024, ranked.length * 512));
  return ranked;
}
