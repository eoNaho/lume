import fs from 'node:fs';
import path from 'node:path';
import type { Config } from './config.js';
import type { DB } from './db.js';

export interface BackupInfo {
  name: string;
  createdAt: number;
  dbBytes: number;
  files: number;
}

const NAME_RE = /^\d{8}-\d{6}$/;

function stamp(d = new Date()) {
  const p = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/**
 * Backup consistente sem parar o servidor:
 *  - banco: `db.backup()` do SQLite (cópia online, segura mesmo com escrita acontecendo);
 *  - arquivos: hardlinks (instantâneo e sem gastar espaço extra, porque os uploads nunca
 *    alteram um arquivo existente: gravam outro e trocam). Se o destino estiver em outro
 *    disco, copia de verdade.
 */
export async function runBackup(db: DB, config: Config): Promise<BackupInfo> {
  const root = config.backup.dir;
  fs.mkdirSync(root, { recursive: true });
  let name = stamp();
  while (fs.existsSync(path.join(root, name))) name = stamp(new Date(Date.now() + 1000));
  const dir = path.join(root, name);
  const tmp = `${dir}.partial`;
  fs.mkdirSync(tmp, { recursive: true });

  try {
    await db.backup(path.join(tmp, 'lume.db'));

    let files = 0;
    // os arquivos de cada pessoa e o catálogo compartilhado
    for (const sub of ['files', 'library']) {
      const src = path.join(config.dataDir, sub);
      if (!fs.existsSync(src)) continue;
      const walk = (from: string, to: string) => {
        fs.mkdirSync(to, { recursive: true });
        for (const e of fs.readdirSync(from, { withFileTypes: true })) {
          const a = path.join(from, e.name);
          const b = path.join(to, e.name);
          if (e.isDirectory()) walk(a, b);
          else if (!e.name.endsWith('.tmp')) {
            try {
              fs.linkSync(a, b);
            } catch (err: unknown) {
              const code = err instanceof Error && 'code' in err ? (err as { code?: unknown }).code : undefined;
              if (code !== 'EXDEV' && code !== 'EPERM') throw err;
              fs.copyFileSync(a, b);
            }
            files++;
          }
        }
      };
      walk(src, path.join(tmp, sub));
    }
    fs.renameSync(tmp, dir);
    prune(root, config.backup.keep);
    return { name, createdAt: Date.now(), dbBytes: fs.statSync(path.join(dir, 'lume.db')).size, files };
  } catch (err) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw err;
  }
}

function prune(root: string, keep: number) {
  const all = fs.readdirSync(root).filter((n) => NAME_RE.test(n)).sort();
  for (const old of all.slice(0, Math.max(0, all.length - keep))) {
    fs.rmSync(path.join(root, old), { recursive: true, force: true });
  }
}

export function listBackups(_dataDir: string, root?: string): BackupInfo[] {
  const dir = root ?? path.join(_dataDir, 'backups');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => NAME_RE.test(n))
    .sort()
    .reverse()
    .map((name) => {
      const dbFile = path.join(dir, name, 'lume.db');
      return { name, createdAt: fs.statSync(path.join(dir, name)).mtimeMs, dbBytes: fs.existsSync(dbFile) ? fs.statSync(dbFile).size : 0, files: 0 };
    });
}

/** Agenda o backup diário na hora configurada. Devolve a função que cancela o agendamento. */
export function scheduleBackups(db: DB, config: Config, log: { info: (m: string) => void; error: (m: unknown) => void }) {
  if (!config.backup.enabled) return () => {};
  let timer: NodeJS.Timeout;
  const arm = () => {
    const next = new Date();
    next.setHours(config.backup.hour, 0, 0, 0);
    if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
    timer = setTimeout(async () => {
      try {
        const info = await runBackup(db, config);
        log.info(`backup ${info.name} ok (${info.files} arquivos)`);
      } catch (e) {
        log.error(e);
      }
      arm();
    }, next.getTime() - Date.now());
    timer.unref();
  };
  arm();
  return () => clearTimeout(timer);
}
