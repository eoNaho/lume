import { createHash } from 'node:crypto';
import fsp from 'node:fs/promises';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { imageMime } from '../library/store.js';
import { NetError, fetchJson, readLimited, safeFetch, type NetDeps } from './net.js';
import type { Provider, ProviderBook, SearchFilters } from './types.js';

/**
 * MangaDex (https://mangadex.org), pela API pública oficial (https://api.mangadex.org/docs).
 * Cada resultado é um VOLUME de um mangá numa língua (série + número, como o Lume organiza); capítulos sem volume
 * viram blocos de 10. O download monta um CBZ com as páginas dos servidores MangaDex@Home e um ComicInfo.xml com
 * série, número, autores, sentido de leitura e o crédito dos grupos de tradução e do MangaDex.
 *
 * Usa User-Agent próprio, no máximo ~4 pedidos/s na API e ~35/min no
 * at-home, só conteúdo "safe" e "suggestive", capítulos externos (editoras oficiais) ficam de fora, crédito aos grupos.
 */

const API = 'https://api.mangadex.org';
const UPLOADS = 'https://uploads.mangadex.org';
const HOSTS = ['=api.mangadex.org', '=uploads.mangadex.org', 'mangadex.network'];
const HEADERS = { 'user-agent': 'Lume-Server (leitor pessoal; https://mangadex.org/about)' };
const DEFAULT_RATINGS = ['safe', 'suggestive', 'erotica'] as const;
const MANGA_PER_PAGE = 3;
export const CHUNK = 10;
const API_GAP_MS = 250;
const AT_HOME_GAP_MS = 1700;
const DOWNLOAD_TIMEOUT_MS = 20 * 60_000;

type Localized = Record<string, string>;

export interface MdManga {
  id: string;
  attributes: {
    title?: Localized;
    altTitles?: Localized[];
    description?: Localized;
    year?: number | null;
    originalLanguage?: string;
    availableTranslatedLanguages?: (string | null)[];
    tags?: { attributes?: { name?: Localized; group?: string } }[];
  };
  relationships?: { type: string; attributes?: { name?: string; fileName?: string } }[];
}

/** `volumes` do /aggregate: chave do volume ("1", "none") → capítulos por número, com o id de um envio. */
export type MdAggregate = Record<string, { volume: string; chapters: Record<string, { chapter: string; id: string }> }>;

/** Línguas da busca no código do MangaDex (o português do Brasil é "pt-br"). */
export function mdLanguages(filter?: SearchFilters['language']): string[] {
  if (filter === 'pt') return ['pt-br', 'pt'];
  if (filter === 'es') return ['es-la', 'es'];
  if (filter) return [filter];
  return ['pt-br', 'en'];
}

/** Língua para o catálogo do Lume ("pt-br" → "pt"). */
const lumeLanguage = (md: string) => md.split('-')[0];

const pick = (l: Localized | undefined, langs: string[]) => {
  if (!l) return undefined;
  for (const k of [...langs, 'en', 'ja-ro', 'ko-ro', 'zh-ro']) if (l[k]?.trim()) return l[k].trim();
  return Object.values(l).find((v) => v?.trim())?.trim();
};

/** Título na língua pedida, senão o principal. */
export function mangaTitle(m: MdManga, lang: string): string {
  const alt = (m.attributes.altTitles ?? []).find((t) => t[lang]?.trim())?.[lang]?.trim();
  return alt ?? pick(m.attributes.title, [lang]) ?? 'Sem título';
}

const people = (m: MdManga, type: 'author' | 'artist') =>
  [...new Set((m.relationships ?? []).filter((r) => r.type === type).map((r) => r.attributes?.name?.trim()).filter((n): n is string => !!n))];

export const mangaCover = (m: MdManga, size: 256 | 512 = 256) => {
  const file = (m.relationships ?? []).find((r) => r.type === 'cover_art')?.attributes?.fileName;
  return file && /^[a-zA-Z0-9._-]+$/.test(file) && file !== '.' && file !== '..' ? `${UPLOADS}/covers/${m.id}/${file}.${size}.jpg` : undefined;
};

/** Língua do mangá que a pessoa quer, na ordem de preferência. */
export const chosenLanguage = (m: MdManga, langs: string[]) =>
  langs.find((l) => (m.attributes.availableTranslatedLanguages ?? []).includes(l));

const num = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
};

export interface MdUnit {
  /** `v:<volume>` ou `n:<bloco>` (capítulos sem volume, em blocos de 10). */
  key: string;
  label: string;
  /** Volume ou bloco, usado só para ordenar. */
  index: number;
  /** Número real que vai no ComicInfo.xml: o volume ou o primeiro capítulo do bloco. */
  number: number;
  chapters: { chapter: string; id: string }[];
}

/** Volumes (em ordem) e, depois, os capítulos sem volume em blocos. */
export function unitsOf(volumes: MdAggregate): MdUnit[] {
  const out: MdUnit[] = [];
  const sortChapters = (c: Record<string, { chapter: string; id: string }>) => Object.values(c).filter((x) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x.id)).sort((a, b) => num(a.chapter) - num(b.chapter));
  const named = Object.values(volumes).filter((v) => v.volume !== 'none' && Number.isFinite(num(v.volume)));
  for (const v of named.sort((a, b) => num(a.volume) - num(b.volume))) {
    const chapters = sortChapters(v.chapters);
    const index = num(v.volume);
    if (chapters.length) out.push({ key: `v:${v.volume}`, label: `Vol. ${v.volume}`, index, number: index, chapters });
  }
  const loose = sortChapters(volumes.none?.chapters ?? {});
  for (let i = 0; i * CHUNK < loose.length; i++) {
    const chapters = loose.slice(i * CHUNK, (i + 1) * CHUNK);
    const a = chapters[0].chapter;
    const b = chapters[chapters.length - 1].chapter;
    const first = num(a);
    out.push({
      key: `n:${i}`,
      label: a === b ? `Cap. ${a}` : `Cap. ${a}–${b}`,
      index: i + 1,
      number: Number.isFinite(first) ? first : i + 1,
      chapters,
    });
  }
  return out;
}

export const makeRef = (mangaId: string, lang: string, key: string) => `${mangaId}|${lang}|${key}`;

export function parseRef(ref: string): { mangaId: string; lang: string; key: string } | null {
  const m = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\|([a-z]{2}(?:-[a-z]{2})?)\|((?:v:[^|]{1,12})|(?:n:\d{1,5}))$/i.exec(ref);
  return m ? { mangaId: m[1], lang: m[2], key: m[3] } : null;
}

const escapeXml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

/** ComicInfo.xml que o leitor de HQ do Lume (e o Komga/Kavita) entende, com o crédito da tradução. */
export function comicInfoXml(info: {
  series: string;
  title: string;
  number: number;
  volume: boolean;
  writers: string[];
  artists: string[];
  summary?: string;
  language: string;
  rtl: boolean;
  groups: string[];
  web: string;
  pages: number;
  /** Capítulos que só existem em sites oficiais e por isso ficaram fora do arquivo. */
  missing?: string[];
}): string {
  const tag = (name: string, value: string | number | undefined) => (value === undefined || value === '' ? '' : `  <${name}>${escapeXml(String(value))}</${name}>\n`);
  const credit = `Tradução: ${info.groups.length ? info.groups.join(', ') : 'grupo não informado'}. Via MangaDex.`;
  const skipped = info.missing?.length ? `${credit} Capítulos fora deste arquivo (só em sites oficiais): ${info.missing.join(', ')}.` : credit;
  return (
    '<?xml version="1.0" encoding="utf-8"?>\n<ComicInfo>\n' +
    tag('Title', info.title) +
    tag('Series', info.series) +
    tag(info.volume ? 'Volume' : 'Number', info.number) +
    tag('Summary', info.summary) +
    tag('Writer', info.writers.join(', ')) +
    tag('Penciller', info.artists.join(', ')) +
    tag('Translator', info.groups.join(', ')) +
    tag('Notes', skipped) +
    tag('Web', info.web) +
    tag('LanguageISO', info.language) +
    tag('PageCount', info.pages) +
    tag('Manga', info.rtl ? 'YesAndRightToLeft' : 'No') +
    '</ComicInfo>\n'
  );
}

function bookOf(m: MdManga, lang: string, unit: MdUnit, cover?: string): ProviderBook {
  const series = mangaTitle(m, lang);
  const writers = people(m, 'author');
  const tags = (m.attributes.tags ?? []).filter((t) => t.attributes?.group === 'genre').map((t) => pick(t.attributes?.name, [lang])).filter(Boolean);
  return {
    ref: makeRef(m.id, lang, unit.key),
    title: `${series} — ${unit.label}`,
    author: writers.join(', '),
    language: lumeLanguage(lang),
    year: m.attributes.year ?? undefined,
    genre: tags[0] ?? 'Mangá',
    description: pick(m.attributes.description, [lang])?.slice(0, 3000),
    cover: cover ?? mangaCover(m),
    files: [{ format: 'cbz' }],
  };
}

const imageExt = (mime: string) => (mime === 'image/png' ? '.png' : mime === 'image/gif' ? '.gif' : mime === 'image/webp' ? '.webp' : '.jpg');

export function mangadexProvider(
  deps: NetDeps = {},
  wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  ratings: readonly string[] = DEFAULT_RATINGS,
): Provider {
  const activeRatings = ratings.length ? ratings : DEFAULT_RATINGS;
  const ratingsQuery = activeRatings.map((r) => `contentRating[]=${encodeURIComponent(r)}`).join('&');
  let nextApi = 0;
  let nextAtHome = 0;
  /** Fila simples: respeita o intervalo mínimo entre pedidos (a API do MangaDex limita por IP). */
  const pace = async (kind: 'api' | 'athome') => {
    const now = Date.now();
    const at = kind === 'api' ? Math.max(now, nextApi) : Math.max(now, nextAtHome);
    if (kind === 'api') nextApi = at + API_GAP_MS;
    else nextAtHome = at + AT_HOME_GAP_MS;
    if (at > now) await wait(at - now);
  };
  const api = async <T>(path: string): Promise<T> => {
    await pace('api');
    try {
      return await fetchJson<T>(`${API}${path}`, { hosts: HOSTS, headers: HEADERS, timeoutMs: 20_000 }, deps, 4 * 1024 * 1024);
    } catch (e) {
      if (e instanceof NetError && e.httpStatus === 429) throw new NetError('rate', 'O MangaDex pediu para ir mais devagar. Tente de novo em um minuto.');
      if (e instanceof NetError && e.code === 'network') throw new NetError('network', 'Não consegui falar com o MangaDex.');
      throw e;
    }
  };
  const manga = async (id: string) =>
    (await api<{ data: MdManga }>(`/manga/${id}?includes[]=cover_art&includes[]=author&includes[]=artist`)).data;
  const aggregate = async (id: string, lang: string) =>
    (await api<{ volumes?: MdAggregate | [] }>(`/manga/${id}/aggregate?translatedLanguage[]=${encodeURIComponent(lang)}`)).volumes;
  const unitsFor = async (id: string, lang: string) => {
    const v = await aggregate(id, lang);
    return Array.isArray(v) || !v ? [] : unitsOf(v);
  };
  const volumeCover = async (m: MdManga, unit: MdUnit) => {
    if (!unit.key.startsWith('v:')) return mangaCover(m, 512);
    const r = await api<{ data?: { attributes?: { fileName?: string } }[] }>(
      `/cover?manga[]=${m.id}&volume[]=${encodeURIComponent(unit.key.slice(2))}&limit=1`,
    );
    const file = r?.data?.[0]?.attributes?.fileName;
    return file && /^[a-zA-Z0-9._-]+$/.test(file) && file !== '.' && file !== '..' ? `${UPLOADS}/covers/${m.id}/${file}.512.jpg` : mangaCover(m, 512);
  };
  const find = async (ref: string) => {
    const parsed = parseRef(ref);
    if (!parsed) throw new NetError('no_file', 'Identificador do MangaDex inválido.');
    const m = await manga(parsed.mangaId);
    const unit = (await unitsFor(parsed.mangaId, parsed.lang)).find((u) => u.key === parsed.key);
    if (!unit) throw new NetError('no_file', 'Este volume não está mais disponível nesta língua no MangaDex.');
    return { ...parsed, m, unit };
  };

  return {
    id: 'mangadex',
    name: 'MangaDex',
    description: 'Mangás traduzidos pela comunidade, por volume, em CBZ. Créditos aos grupos de tradução no arquivo.',
    kind: 'builtin',
    hosts: HOSTS,
    allowPrivate: false,

    async search(query, page, filters) {
      if (filters?.format && filters.format !== 'cbz') return { items: [], hasMore: false };
      const langs = mdLanguages(filters?.language);
      const params = [
        'limit=' + MANGA_PER_PAGE,
        'offset=' + (page - 1) * MANGA_PER_PAGE,
        'includes[]=cover_art',
        'includes[]=author',
        ratingsQuery,
        query.trim() ? `title=${encodeURIComponent(query.trim())}&order[relevance]=desc` : 'order[followedCount]=desc',
        ...langs.map((l) => `availableTranslatedLanguage[]=${encodeURIComponent(l)}`),
      ];
      const r = await api<{ data?: MdManga[]; total?: number }>(`/manga?${params.join('&')}`);
      const items: ProviderBook[] = [];
      for (const m of r.data ?? []) {
        if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(m.id)) continue;
        const lang = chosenLanguage(m, langs);
        if (!lang) continue;
        const y = m.attributes.year ?? undefined;
        if (y && ((filters?.fromYear && y < filters.fromYear) || (filters?.toYear && y > filters.toYear))) continue;
        for (const unit of await unitsFor(m.id, lang)) items.push(bookOf(m, lang, unit));
      }
      return { items, hasMore: (r.total ?? 0) > page * MANGA_PER_PAGE };
    },

    async resolve(ref) {
      const { m, lang, unit } = await find(ref);
      if (unit.chapters.length > 100) throw new NetError('too_big', 'Este volume tem mais capítulos do que o servidor consegue importar de uma vez.');
      return bookOf(m, lang, unit, await volumeCover(m, unit));
    },

    async download(ref, format, destination, maxBytes) {
      if (format !== 'cbz') throw new NetError('no_file', 'O MangaDex só oferece CBZ.');
      const { m, lang, unit } = await find(ref);
      if (unit.chapters.length > 100) throw new NetError('too_big', 'Este volume tem mais capítulos do que o servidor consegue importar de uma vez.');
      // dados dos capítulos (título, páginas, grupo); externos (editoras oficiais) não têm páginas aqui
      const info = await api<{ data?: { id: string; attributes?: { chapter?: string; pages?: number; externalUrl?: string | null }; relationships?: { type: string; attributes?: { name?: string } }[] }[] }>(
        `/chapter?${unit.chapters.map((c) => `ids[]=${c.id}`).join('&')}&limit=100&includes[]=scanlation_group&includeExternalUrl=0&${ratingsQuery}`,
      );
      const byId = new Map((info.data ?? []).map((c) => [c.id, c]));
      const usable = (c: { id: string }) => {
        const a = byId.get(c.id)?.attributes;
        return !!a && !a.externalUrl && (a.pages ?? 0) > 0;
      };
      const chapters = unit.chapters.filter(usable);
      if (!chapters.length) throw new NetError('no_file', 'Este volume só tem capítulos em sites oficiais; não há páginas no MangaDex.');
      // capítulos que só estão em sites oficiais (ou sem páginas) ficam de fora, mas o resto do volume é entregue
      const missing = unit.chapters.filter((c) => !usable(c)).map((c) => c.chapter);
      const groups = [...new Set((info.data ?? []).flatMap((c) => (c.relationships ?? []).filter((r) => r.type === 'scanlation_group').map((r) => r.attributes?.name?.trim())).filter((n): n is string => !!n))];

      const deadline = Date.now() + DOWNLOAD_TIMEOUT_MS;
      const files: Zippable = {};
      let total = 0;
      let pages = 0;
      for (const [ci, ch] of chapters.entries()) {
        await pace('athome');
        const home = await api<{ baseUrl?: string; chapter?: { hash?: string; data?: string[] } }>(`/at-home/server/${ch.id}`);
        const base = home.baseUrl;
        const hash = home.chapter?.hash;
        const list = home.chapter?.data ?? [];
        if (!base || !hash || !/^[a-f0-9]+$/i.test(hash) || !Array.isArray(list) || !list.length || list.length > 500 || list.some((file) => typeof file !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(file) || file === '.' || file === '..')) throw new NetError('no_file', `O capítulo ${ch.chapter} não tem páginas válidas disponíveis agora.`);
        for (const [pi, file] of list.entries()) {
          const remaining = deadline - Date.now();
          if (remaining <= 0) throw new NetError('timeout', 'O download do MangaDex demorou demais. Tente novamente.');
          const { res } = await safeFetch(`${base}/data/${hash}/${encodeURIComponent(file)}`, { hosts: HOSTS, headers: HEADERS, timeoutMs: Math.min(60_000, remaining) }, deps);
          const bytes = await readLimited(res, Math.max(1, maxBytes - total));
          const mime = imageMime(bytes);
          if (!mime) throw new NetError('no_file', 'O MangaDex não entregou uma imagem válida.');
          total += bytes.length;
          if (total > maxBytes) throw new NetError('too_big', 'O volume excede o limite de importação deste servidor.');
          files[`${String(ci + 1).padStart(3, '0')}-${String(pi + 1).padStart(3, '0')}${imageExt(mime)}`] = [bytes, { level: 0 }];
          pages++;
        }
      }
      const series = mangaTitle(m, lang);
      files['ComicInfo.xml'] = strToU8(
        comicInfoXml({
          series,
          title: `${series} — ${unit.label}${missing.length ? ' (parcial)' : ''}`,
          number: unit.number,
          volume: unit.key.startsWith('v:'),
          writers: people(m, 'author'),
          artists: people(m, 'artist'),
          summary: pick(m.attributes.description, [lang])?.slice(0, 3000),
          language: lumeLanguage(lang),
          // mangá japonês lê da direita para a esquerda; manhwa e manhua, não
          rtl: m.attributes.originalLanguage === 'ja',
          groups,
          web: `https://mangadex.org/title/${m.id}`,
          pages,
          missing,
        }),
      );
      const zip = zipSync(files);
      if (zip.length > maxBytes) throw new NetError('too_big', 'O volume excede o limite de importação deste servidor.');
      await fsp.writeFile(destination, zip);
      return { format: 'cbz', size: zip.length, sha256: createHash('sha256').update(zip).digest('hex') };
    },
  };
}
