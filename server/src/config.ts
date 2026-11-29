import path from 'node:path';

export type RegistrationMode = 'invite' | 'open' | 'closed';

export interface Config {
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
  logLevel: string;
}

const MB = 1024 * 1024;

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, overrides: Partial<Config> = {}): Config {
  const reg = (env.LUME_REGISTRATION ?? 'invite') as RegistrationMode;
  const cfg: Config = {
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
    logLevel: env.LUME_LOG_LEVEL ?? 'info',
  };
  return { ...cfg, ...overrides, backup: { ...cfg.backup, ...(overrides.backup ?? {}) } };
}
