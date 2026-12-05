import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { load, type CheerioAPI } from 'cheerio';
import { detectFormat, type BookFormat } from '../library/format.js';
import { looksLikeMobi, mobiToEpub } from '../library/mobi.js';
import { matchesSearchFilters } from './filters.js';
import { NetError, assertSafeUrl, hostAllowed, readLimited, type NetDeps } from './net.js';
import type { Provider, ProviderBook, SearchFilters, SearchResult } from './types.js';

/**
 * Anna's Archive não tem API pública de busca: o servidor lê a página de resultados e usa o MD5 de cada
 * edição para pedir o download rápido. A chave da conta é a mesma que autoriza o fast_download; ela fica
 * só na configuração do servidor e nunca é gravada em log.
 */

const CACHE_MS = 10 * 60_000;
const SESSION_TTL_MS = 6 * 60 * 60_000;
const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 30_000;
const DOWNLOAD_TIMEOUT_MS = 180_000;
const MAX_SEARCH_BYTES = 4 * 1024 * 1024;
const MAX_JSON_BYTES = 256 * 1024;
const MD5 = /^[a-f0-9]{32}$/i;
const FORMATS: Record<string, BookFormat | undefined> = {
  epub: 'epub', pdf: 'pdf', cbz: 'cbz',
  mobi: 'epub', azw: 'epub', azw3: 'epub',
};
const HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'accept-language': 'en-US,en;q=0.9',
};

export interface AnnasResult {
  title: string;
  author: string;
  format: string | null;
  year: string | null;
  language: string | null;
  size: string | null;
  publisher: string | null;
  cover_url: string | null;
  url: string;
  md5: string;
}

type Selection = ReturnType<CheerioAPI>;

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

const SIZE_RE = /^\d+(?:\.\d+)?\s*(?:B|KB|MB|GB|TB)$/i;
const YEAR_RE = /^\d{4}$/;
const LANGUAGE_RE = /\[[a-z]{2,3}(?:-[a-z0-9]+)?\]/i;

/** Um formato é um token curto que começa com letra: "2014" e "0.4MB" ficam de fora. */
function asFormat(segment: string): string | null {
  if (segment.includes('[')) return null;
  const token = segment.toLowerCase();
  const stripped = token.replace(/-/g, '');
  return stripped && /^\p{L}[\p{L}\d]*$/u.test(stripped) && token.length <= 6 ? token : null;
}

function parseMeta(metaText: string): Pick<AnnasResult, 'language' | 'format' | 'size' | 'year'> {
  const segments = metaText.split('·').map((s) => s.trim());
  const sizeAt = segments.findIndex((s) => SIZE_RE.test(s));
  let format = sizeAt > 0 ? asFormat(segments[sizeAt - 1]) : null;
  // Um idioma sem o código ("Dutch") também passa pelo teste de formato; se houver um formato conhecido
  // na linha, ele vence. Sem isso, uma edição EPUB seria descartada por "dutch" não ser EPUB/PDF/CBZ.
  if (!format || !FORMATS[format]) {
    format = segments.map(asFormat).find((token) => token && FORMATS[token]) ?? format;
  }
  if (!format) {
    for (const segment of segments) {
      if ((format = asFormat(segment))) break;
    }
  }
  return {
    language: segments.find((s) => LANGUAGE_RE.test(s)) || null,
    format,
    size: sizeAt >= 0 ? segments[sizeAt].replace(/\s+/g, '') : null,
    year: segments.find((s) => YEAR_RE.test(s)) || null,
  };
}

/** Fallback: acha a linha de metadados pelo emoji/· quando as classes do site mudam. */
function findMetaDiv($: CheerioAPI, card: Selection): Selection | null {
  let found: Selection | null = null;
  card.find('div').each((_, el) => {
    if (found) return;
    const div = $(el);
    const text = div.text();
    const hasSignature =
      text.includes('📕') || text.includes('📘') || text.includes('📗') || text.includes('GB') || text.includes('MB') || text.includes('KB');
    if (text.includes('·') && hasSignature && div.find('div').length === 0) found = div;
  });
  return found;
}

/** Lê os cartões da página de resultados. Função pura, sem rede. */
export function parseAnnasSearch(html: string, baseUrl: string): AnnasResult[] {
  const $ = load(html);
  const base = baseUrl.replace(/\/$/, '');
  const results: AnnasResult[] = [];
  const seen = new Set<string>();

  $("a.js-vim-focus[href*='/md5/']").each((_, el) => {
    const titleLink = $(el);
    const href = titleLink.attr('href') || '';
    let md5 = '';
    try {
      md5 = new URL(href, `${base}/`).pathname.split('/').filter(Boolean).pop() ?? '';
    } catch {
      return;
    }
    // A mesma edição pode aparecer em mais de um link (capa e título); o MD5 identifica o livro.
    if (!MD5.test(md5) || seen.has(md5)) return;
    const title = clean(titleLink.text());
    if (!title) return;
    seen.add(md5);

    // Sobe até o cartão do resultado para não misturar autor/capa de outro livro.
    let card: Selection = titleLink;
    let foundCard = false;
    for (let i = 0; i < 6; i++) {
      const parent = card.parent();
      if (parent.length === 0) break;
      card = parent;
      if (card.hasClass('flex') && card.hasClass('pt-3')) {
        foundCard = true;
        break;
      }
    }
    if (!foundCard) card = titleLink;

    const iconLinkText = (icon: string) => {
      const span = card.find(`span[class*='icon-[mdi--${icon}]']`).first();
      const link = span.length ? span.closest('a') : span;
      return link.length ? clean(link.text()) : '';
    };
    const author = iconLinkText('user-edit');
    const publisher = iconLinkText('company') || null;

    let cover: string | null = null;
    const coverImg = card.find("div[id^='list_cover_aarecord_id__'] img").first();
    const src = coverImg.attr('src');
    if (src) {
      try {
        const resolved = new URL(src, `${base}/`);
        if (resolved.protocol === 'https:' || resolved.protocol === 'http:') cover = resolved.toString();
      } catch {
        /* capa inválida */
      }
    }

    const metaDiv = card
      .find('div.font-semibold.text-sm')
      .filter((__, div) => ($(div).attr('class') || '').includes('leading-[1.2]'))
      .first();
    const metaNode = metaDiv.length ? metaDiv : findMetaDiv($, card);
    const meta = metaNode
      ? parseMeta(metaNode.text())
      : { language: null, format: null, size: null, year: null };

    results.push({
      title,
      author,
      format: meta.format,
      year: meta.year,
      language: meta.language,
      size: meta.size,
      publisher,
      cover_url: cover,
      url: `${base}/md5/${md5}`,
      md5,
    });
  });

  return results;
}

function networkError(error: unknown): NetError {
  const name = (error as { name?: string })?.name;
  return new NetError(
    name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network',
    "Não consegui falar com a Anna's Archive.",
  );
}

function challengeError(): NetError {
  return new NetError(
    'blocked',
    "A Anna's Archive pediu verificação de robô. Confira a chave da conta em LUME_ANNAS_KEY.",
  );
}

/** Um desafio vem como 403 do DDoS-Guard ou como redirecionamento com `check=1`. */
function isChallenge(res: Response): boolean {
  if (res.status === 403 && /ddos-guard/i.test(res.headers.get('server') || '')) return true;
  const location = res.headers.get('location') || '';
  return res.status >= 300 && res.status < 400 && /[?&]check=1/.test(location);
}

/**
 * A página normal da Anna's Archive menciona "DDOS-GUARD" em comentários de cache; a tela de desafio tem
 * marcas próprias. Usar só "ddos-guard" aqui transformaria uma busca sem resultados em erro.
 */
const CHALLENGE_PAGE = /ddos-guard\.net|__ddg\d?_|<title>[^<]*ddos-?guard/i;

function challengeInBody(text: string): boolean {
  return CHALLENGE_PAGE.test(text);
}

function parseSize(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const match = /^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB|TB)$/i.exec(raw);
  if (!match) return undefined;
  const unit = ({ B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 } as const)[
    match[2].toUpperCase() as 'B' | 'KB' | 'MB' | 'GB' | 'TB'
  ];
  const size = Math.round(Number(match[1]) * unit);
  return Number.isSafeInteger(size) && size > 0 ? size : undefined;
}

function languageCode(raw: string | null): string {
  if (!raw) return '';
  const match = /\[([a-z]{2,3}(?:-[a-z0-9]+)?)\]/i.exec(raw);
  return match ? match[1].toLowerCase() : clean(raw);
}

function safeCover(raw: string | null, hosts: readonly string[]): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    return hostAllowed(url.hostname, hosts) ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Hosts das capas que o servidor aceita repassar, além do próprio espelho. */
function coverHosts(baseHost: string): string[] {
  const parts = baseHost.split('.');
  const parent = parts.length > 2 ? parts.slice(-2).join('.') : baseHost;
  return [...new Set([baseHost, parent, 'z-lib.sk', 'annas-archive.org', 'annas-archive.li'])];
}

export function annasProvider(baseUrl: string, key: string | undefined, deps: NetDeps = {}): Provider {
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:') throw new Error('LUME_ANNAS_BASE_URL precisa usar https://.');
  const baseHost = base.hostname.toLowerCase();
  const hosts = coverHosts(baseHost);
  const net = { hosts: [baseHost], allowPrivate: false };
  const doFetch = deps.fetchImpl ?? fetch;
  const refs = new Map<string, { book: ProviderBook; expiresAt: number }>();
  let session: { cookie: string; at: number } | null = null;
  let loginPromise: Promise<string> | null = null;

  const login = async (): Promise<string> => {
    await assertSafeUrl(`${base.origin}/account/`, net, deps);
    let res: Response;
    try {
      res = await doFetch(`${base.origin}/account/`, {
        method: 'POST',
        headers: { ...HEADERS, 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ key: key ?? '' }).toString(),
        redirect: 'manual',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw networkError(error);
    }
    if (isChallenge(res)) throw challengeError();
    const cookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : [res.headers.get('set-cookie') ?? ''];
    const cookie = cookies
      .map((value) => value.split(';')[0].trim())
      .filter((value) => value.startsWith('aa_') && value.includes('='))
      .join('; ');
    if (!cookie) {
      // A página de bloqueio às vezes vem como 200; sem ler o corpo não dá para distinguir de uma chave errada.
      const body = await readLimited(res, MAX_JSON_BYTES).catch(() => Buffer.alloc(0));
      if (challengeInBody(body.toString('utf8'))) throw challengeError();
      throw new NetError(
        'network',
        "A Anna's Archive recusou a chave da conta. Confira LUME_ANNAS_KEY.",
      );
    }
    res.body?.cancel().catch(() => {});
    return cookie;
  };

  const ensureSession = async (force = false): Promise<string | null> => {
    if (!key) return null;
    if (!force && session && Date.now() - session.at < SESSION_TTL_MS) return session.cookie;
    if (!loginPromise) {
      loginPromise = login()
        .then((cookie) => {
          session = { cookie, at: Date.now() };
          return cookie;
        })
        .finally(() => {
          loginPromise = null;
        });
    }
    return loginPromise;
  };

  /** Segue redirecionamentos à mão para detectar o desafio e validar cada host. */
  const fetchFollowing = async (
    rawUrl: string,
    headers: Record<string, string>,
  ): Promise<Response> => {
    const origin = new URL(rawUrl).origin;
    let current = new URL(rawUrl);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertSafeUrl(current.toString(), net, deps);
      const hopHeaders = { ...headers };
      if (current.origin !== origin) delete hopHeaders.cookie;
      let res: Response;
      try {
        res = await doFetch(current.toString(), {
          redirect: 'manual',
          headers: hopHeaders,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        throw networkError(error);
      }
      if (isChallenge(res)) throw challengeError();
      if (res.status < 300 || res.status >= 400) return res;
      const location = res.headers.get('location');
      res.body?.cancel().catch(() => {});
      if (!location) return res;
      current = new URL(location, current);
    }
    throw new NetError('network', "A Anna's Archive redirecionou demais.");
  };

  const searchPage = async (term: string, page: number, filters: SearchFilters, cookie: string | null) => {
    const url = new URL(`${base.origin}/search`);
    url.searchParams.set('q', term);
    if (page > 1) url.searchParams.set('page', String(page));
    if (filters.format) url.searchParams.set('ext', filters.format);
    if (filters.language) url.searchParams.set('lang', filters.language);
    const headers: Record<string, string> = { ...HEADERS };
    if (cookie) headers.cookie = cookie;
    const res = await fetchFollowing(url.toString(), headers);
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      throw new NetError('http', `A Anna's Archive respondeu ${res.status}.`, res.status);
    }
    return (await readLimited(res, MAX_SEARCH_BYTES)).toString('utf8');
  };

  const toBook = (result: AnnasResult): ProviderBook | null => {
    const format = result.format ? FORMATS[result.format] : undefined;
    if (!format) return null;
    const year = result.year ? Number(result.year) : undefined;
    return {
      ref: result.md5,
      title: result.title,
      author: result.author,
      language: languageCode(result.language),
      year: Number.isInteger(year) && (year ?? 0) > 0 ? year : undefined,
      cover: safeCover(result.cover_url, hosts),
      files: [{ format, size: parseSize(result.size) }],
      // Sem a chave da conta a busca até funciona, mas o download rápido não; melhor o app já saber.
      canDownload: !!key,
    };
  };

  const fastDownloadUrl = async (md5: string): Promise<string> => {
    const url = new URL(`${base.origin}/dyn/api/fast_download.json`);
    url.searchParams.set('md5', md5);
    url.searchParams.set('key', key ?? '');
    const res = await fetchFollowing(url.toString(), HEADERS);
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      throw new NetError('http', "A Anna's Archive recusou o download.", res.status);
    }
    let data: { download_url?: unknown; error?: unknown };
    const body = (await readLimited(res, MAX_JSON_BYTES)).toString('utf8');
    if (challengeInBody(body)) throw challengeError();
    try {
      data = JSON.parse(body) as typeof data;
    } catch {
      throw new NetError('type', "A Anna's Archive respondeu algo que não é JSON.");
    }
    if (typeof data.download_url !== 'string' || !data.download_url) {
      const message = typeof data.error === 'string' && data.error ? data.error : "A Anna's Archive não devolveu um link de download.";
      throw new NetError('no_file', message);
    }
    let downloadUrl: URL;
    try {
      downloadUrl = new URL(data.download_url);
    } catch {
      throw new NetError('blocked', "A Anna's Archive devolveu um link de download inválido.");
    }
    if (downloadUrl.protocol !== 'https:') {
      throw new NetError('blocked', "A Anna's Archive devolveu um link de download que não usa https.");
    }
    return downloadUrl.toString();
  };

  const saveDownload = async (
    rawUrl: string,
    destination: string,
    maxBytes: number,
    expected: BookFormat,
  ): Promise<{ size: number; sha256: string }> => {
    let current = new URL(rawUrl);
    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        await assertSafeUrl(current.toString(), { hosts: [`=${current.hostname}`], allowPrivate: false }, deps);
        let res: Response;
        try {
          res = await doFetch(current.toString(), {
            redirect: 'manual',
            headers: { 'user-agent': HEADERS['user-agent'] },
            signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
          });
        } catch (error) {
          throw networkError(error);
        }
        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          res.body?.cancel().catch(() => {});
          if (!location) throw new NetError('http', 'O link de download redirecionou sem destino.');
          current = new URL(location, current);
          continue;
        }
        if (!res.ok) {
          res.body?.cancel().catch(() => {});
          throw new NetError('http', `O servidor do arquivo respondeu ${res.status}.`, res.status);
        }
        const declared = Number(res.headers.get('content-length'));
        if (Number.isFinite(declared) && declared > maxBytes) {
          res.body?.cancel().catch(() => {});
          throw new NetError('too_big', 'O arquivo excede o limite de importação deste servidor.');
        }
        if (!res.body) throw new NetError('no_file', 'A fonte não enviou o arquivo.');

        const hash = createHash('sha256');
        let size = 0;
        const meter = new Transform({
          transform(chunk: Buffer, _encoding, callback) {
            size += chunk.length;
            if (size > maxBytes) {
              callback(new NetError('too_big', 'O arquivo excede o limite de importação deste servidor.'));
              return;
            }
            hash.update(chunk);
            callback(null, chunk);
          },
        });
        await pipeline(Readable.fromWeb(res.body as never), meter, fs.createWriteStream(destination));
        if (size <= 0) throw new NetError('no_file', 'A fonte não enviou um arquivo.');

        const head = Buffer.alloc(1024);
        const handle = await fsp.open(destination, 'r');
        let read = 0;
        try {
          ({ bytesRead: read } = await handle.read(head, 0, head.length, 0));
        } finally {
          await handle.close();
        }
        let format = detectFormat(head.subarray(0, read), expected);
        if (format !== expected && expected === 'epub' && looksLikeMobi(head.subarray(0, read))) {
          const converted = mobiToEpub(new Uint8Array(await fsp.readFile(destination)));
          await fsp.writeFile(destination, converted);
          hash.update(converted);
          return { size: converted.length, sha256: createHash('sha256').update(converted).digest('hex') };
        }
        if (format !== expected) {
          throw new NetError('no_file', 'O arquivo baixado não corresponde ao formato anunciado.');
        }
        return { size, sha256: hash.digest('hex') };
      }
      throw new NetError('http', 'Redirecionamentos demais no download.');
    } catch (error) {
      await fsp.rm(destination, { force: true }).catch(() => {});
      throw error;
    }
  };

  return {
    id: 'annas',
    name: "Anna's Archive",
    description: 'Busque por título, autor, ISBN ou MD5. O servidor usa a chave da conta configurada para baixar a edição.',
    kind: 'builtin',
    hosts,
    allowPrivate: false,

    async search(query, page, filters: SearchFilters = {}): Promise<SearchResult> {
      const term = query.trim();
      if (!term) return { items: [], hasMore: false };
      const cookie = await ensureSession();
      let html: string;
      try {
        html = await searchPage(term, page, filters, cookie);
      } catch (error) {
        // A sessão em cache pode ter expirado; entra de novo uma vez antes de desistir.
        if (key && error instanceof NetError && error.code === 'blocked') {
          html = await searchPage(term, page, filters, await ensureSession(true));
        } else {
          throw error;
        }
      }

      const parsed = parseAnnasSearch(html, base.origin);
      if (!parsed.length && challengeInBody(html)) throw challengeError();
      const items = parsed.map(toBook).filter((book): book is ProviderBook => !!book);
      const filtered = items.filter((book) => matchesSearchFilters(book, filters));
      const expiresAt = Date.now() + CACHE_MS;
      for (const book of filtered) refs.set(book.ref, { book, expiresAt });
      for (const [ref, value] of refs) if (value.expiresAt <= Date.now()) refs.delete(ref);
      while (refs.size > 500) refs.delete(refs.keys().next().value!);
      return { items: filtered, hasMore: page < 100 && parsed.length > 0 };
    },

    async resolve(ref) {
      if (!MD5.test(ref)) throw new NetError('no_file', 'Identificador de livro inválido.');
      const cached = refs.get(ref);
      if (!cached || cached.expiresAt <= Date.now()) {
        throw new NetError('no_file', 'A busca expirou. Pesquise o livro novamente.');
      }
      return cached.book;
    },

    async download(ref, format, destination, maxBytes) {
      if (!MD5.test(ref)) throw new NetError('no_file', 'Identificador de livro inválido.');
      if (!key) throw new NetError('network', "Configure LUME_ANNAS_KEY para baixar da Anna's Archive.");
      const cached = refs.get(ref);
      const advertised = cached?.book.files.find((file) => file.format === format);
      if (!cached || cached.expiresAt <= Date.now() || !advertised) {
        throw new NetError('no_file', 'A busca expirou ou o formato não está disponível. Pesquise o livro novamente.');
      }
      if (advertised.size && advertised.size > maxBytes) {
        throw new NetError('too_big', 'O arquivo excede o limite de importação deste servidor.');
      }
      const url = await fastDownloadUrl(ref);
      const { size, sha256 } = await saveDownload(url, destination, maxBytes, format);
      return { format, size, sha256 };
    },
  };
}
