import path from 'node:path';

export type RegistrationMode = 'invite' | 'open' | 'closed';

export type ImportPolicy = 'users' | 'admin';

export interface OpdsFeed {
  id: string;
  url: string;
}

/** Fontes de onde o servidor pode baixar livros para o catálogo compartilhado. */
export interface ProvidersConfig {
  /** Fontes embutidas ligadas: `gutenberg`, `openlibrary`, `zlib`, `annas`, `hqnow`, `mangadex`. */
  enabled: string[];
  /** Diretório persistente da sessão do cliente zlib. */
  zlibHome: string;
  /** Executável do cliente oficial zlib. */
  zlibBinary: string;
  /** Espelho da Anna's Archive. Sempre https: a chave da conta viaja nas requisições. */
  annasBaseUrl: string;
  /** Chave secreta da conta da Anna's Archive. Só fica no servidor, nunca no app. */
  annasKey?: string;
  /** Catálogos OPDS cadastrados pelo admin (`id=url`). Só o host de cada um é acessado. */
  opds: OpdsFeed[];
  /** Quem pode mandar o servidor baixar de uma fonte. */
  importPolicy: ImportPolicy;
  /** Tamanho máximo de um arquivo baixado de uma fonte. */
  maxBytes: number;
  /** Importações por pessoa por hora. 0 = sem limite. */
  hourlyLimit: number;
  /** Contato opcional enviado à Open Library no User-Agent das buscas. */
  openLibraryContact?: string;
  /** Classificações de conteúdo aceitas no MangaDex (`safe`, `suggestive`, `erotica`, `pornographic`). */
  mangadexRatings: string[];
}

export interface Config {
  /** URL interna do serviço Piper; vazio desativa a síntese no servidor. */
  ttsUrl?: string;
  port: number;
  host: string;
  dataDir: string;
  /** invite: só com convite (o primeiro usuário entra livre e vira admin). open: qualquer um. closed: ninguém. */
  registration: RegistrationMode;
  maxUploadBytes: number;
  /** Cota de arquivos por usuário. 0 = sem limite. */
  quotaBytes: number;
  sessionDays: number;
  backup: { enabled: boolean; hour: number; keep: number; dir: string };
  providers: ProvidersConfig;
  /** Serve o catálogo em OPDS (`/opds`) para leitores de terceiros, com login e senha (HTTP Basic). Desligado por padrão. */
  opdsServer: boolean;
  logLevel: string;
}

const MB = 1024 * 1024;

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : fallback;
}

const KNOWN_PROVIDERS = ['gutenberg', 'openlibrary', 'zlib', 'annas', 'hqnow', 'mangadex'];
const KNOWN_MANGADEX_RATINGS = ['safe', 'suggestive', 'erotica', 'pornographic'];

export function parseMangadexRatings(raw: string | undefined): string[] {
  const list = (raw ?? 'safe,suggestive,erotica')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => KNOWN_MANGADEX_RATINGS.includes(s));
  const unique = [...new Set(list)];
  return unique.length ? unique : ['safe', 'suggestive', 'erotica'];
}

/**
 * A chave da conta viaja no login e no link do download rápido, então um endereço http a exporia em
 * texto puro. Recusar na partida é melhor do que descobrir depois.
 */
export function parseAnnasBaseUrl(raw: string | undefined): string {
  const value = raw?.trim() || 'https://annas-archive.gd';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`LUME_ANNAS_BASE_URL não é um endereço válido: ${value}`);
  }
  if (url.protocol !== 'https:') {
    throw new Error('LUME_ANNAS_BASE_URL precisa usar https:// — a chave da conta seria enviada sem criptografia.');
  }
  return url.origin;
}

/** `LUME_OPDS_FEEDS="casa=http://100.64.0.2:8080/opds"` */
export function parseOpdsFeeds(raw: string | undefined): OpdsFeed[] {
  const out: OpdsFeed[] = [];
  for (const part of (raw ?? '').split(',')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const id = part.slice(0, i).trim().toLowerCase();
    const url = part.slice(i + 1).trim();
    if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(id) || KNOWN_PROVIDERS.includes(id) || out.some((f) => f.id === id)) continue;
    try {
      const u = new URL(url);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
    } catch {
      continue;
    }
    out.push({ id, url });
  }
  return out;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, overrides: Partial<Config> = {}): Config {
  const reg = (env.LUME_REGISTRATION ?? 'invite') as RegistrationMode;
  const cfg: Config = {
    ttsUrl: env.LUME_TTS_URL?.trim() || undefined,
    port: num(env.LUME_PORT, 3000),
    host: env.LUME_HOST ?? '0.0.0.0',
    dataDir: path.resolve(env.LUME_DATA_DIR ?? './data'),
    registration: ['invite', 'open', 'closed'].includes(reg) ? reg : 'invite',
    maxUploadBytes: num(env.LUME_MAX_UPLOAD_MB, 512) * MB,
    quotaBytes: num(env.LUME_QUOTA_MB, 0) * MB,
    sessionDays: num(env.LUME_SESSION_DAYS, 90),
    backup: {
      enabled: (env.LUME_BACKUP_ENABLED ?? 'true') !== 'false',
      hour: Math.min(23, Math.max(0, num(env.LUME_BACKUP_HOUR, 4))),
      keep: Math.max(1, num(env.LUME_BACKUP_KEEP, 14)),
      dir: path.resolve(env.LUME_BACKUP_DIR ?? path.join(env.LUME_DATA_DIR ?? './data', 'backups')),
    },
    providers: {
      enabled: (env.LUME_PROVIDERS ?? 'gutenberg,openlibrary')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => KNOWN_PROVIDERS.includes(s)),
      zlibHome: path.resolve(env.LUME_ZLIB_HOME ?? path.join(env.LUME_DATA_DIR ?? './data', 'zlib-home')),
      zlibBinary: env.LUME_ZLIB_BINARY?.trim() || 'zlib',
      annasBaseUrl: parseAnnasBaseUrl(env.LUME_ANNAS_BASE_URL),
      annasKey: env.LUME_ANNAS_KEY?.trim() || undefined,
      opds: parseOpdsFeeds(env.LUME_OPDS_FEEDS),
      importPolicy: env.LUME_PROVIDER_IMPORT === 'admin' ? 'admin' : 'users',
      maxBytes: num(env.LUME_PROVIDER_MAX_MB, 100) * MB,
      hourlyLimit: Math.max(0, num(env.LUME_PROVIDER_HOURLY_LIMIT, 20)),
      openLibraryContact: env.LUME_OPEN_LIBRARY_CONTACT?.trim().replace(/[\r\n]+/g, ' '),
      mangadexRatings: parseMangadexRatings(env.LUME_MANGADEX_RATINGS),
    },
    opdsServer: env.LUME_OPDS_SERVER === 'true',
    logLevel: env.LUME_LOG_LEVEL ?? 'info',
  };
  return { ...cfg, ...overrides, backup: { ...cfg.backup, ...(overrides.backup ?? {}) }, providers: { ...cfg.providers, ...(overrides.providers ?? {}) } };
}
