import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { runBackup, listBackups } from '../backup.js';
import { hashPassword, newInviteCode } from '../security.js';

interface AdminUserRow {
  id: string;
  username: string;
  display_name: string;
  is_admin: number;
  disabled: number;
  created_at: number;
  totp: number;
  bytes: number;
  minutes: number;
}

interface InviteRow {
  code: string;
  created_at: number;
  expires_at: number;
  used_by: string | null;
  used_at: number | null;
}

export type StorageKind = 'books' | 'audiobooks' | 'comics' | 'other';

const KIND_BY_EXT: Record<string, StorageKind> = {
  epub: 'books', pdf: 'books', txt: 'books', mobi: 'books', azw3: 'books', fb2: 'books',
  m4b: 'audiobooks', m4a: 'audiobooks', mp3: 'audiobooks', aac: 'audiobooks', ogg: 'audiobooks', opus: 'audiobooks', flac: 'audiobooks', wav: 'audiobooks',
  cbz: 'comics', cbr: 'comics', cbt: 'comics', cb7: 'comics',
};

/** Tipo de um arquivo pela extensão; sem extensão conhecida, pelo MIME (áudio, quadrinho). */
export function storageKind(filename: string, mime = ''): StorageKind {
  const ext = filename.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  if (KIND_BY_EXT[ext]) return KIND_BY_EXT[ext];
  if (mime.startsWith('audio/')) return 'audiobooks';
  if (mime.includes('comicbook') || mime.includes('cbz') || mime.includes('cbr')) return 'comics';
  if (mime === 'application/epub+zip' || mime === 'application/pdf' || mime.startsWith('text/')) return 'books';
  return 'other';
}

export default async function adminRoutes(app: FastifyInstance) {
  const { db, config } = app;

  app.get('/v1/admin/users', { preHandler: app.requireAdmin }, async () => {
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.is_admin, u.disabled, u.created_at,
                (u.totp_secret IS NOT NULL AND u.totp_secret != '') AS totp,
                COALESCE((SELECT SUM(size) FROM files f WHERE f.user_id = u.id), 0) AS bytes,
                COALESCE((SELECT SUM(minutes) FROM reading_days r WHERE r.user_id = u.id), 0) AS minutes
           FROM users u ORDER BY u.created_at`,
      )
      .all() as AdminUserRow[];
    return {
      users: rows.map((r) => ({
        id: r.id,
        username: r.username,
        displayName: r.display_name,
        isAdmin: r.is_admin === 1,
        disabled: r.disabled === 1,
        totpEnabled: r.totp === 1,
        createdAt: r.created_at,
        storageBytes: r.bytes,
        totalMinutes: r.minutes,
      })),
    };
  });

  app.patch('/v1/admin/users/:id', { preHandler: app.requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z.object({ disabled: z.boolean().optional(), isAdmin: z.boolean().optional() }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid', message: 'Dados inválidos.' });
    if (id === req.user.id) return reply.code(400).send({ error: 'self', message: 'Você não pode alterar a própria conta aqui.' });
    db.prepare('UPDATE users SET disabled = COALESCE(?, disabled), is_admin = COALESCE(?, is_admin) WHERE id = ?').run(
      body.data.disabled === undefined ? null : body.data.disabled ? 1 : 0,
      body.data.isAdmin === undefined ? null : body.data.isAdmin ? 1 : 0,
      id,
    );
    if (body.data.disabled) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    return { ok: true };
  });

  app.post('/v1/admin/users/:id/password', { preHandler: app.requireAdmin, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z.object({ password: z.string().min(8).max(200), clearTotp: z.boolean().optional() }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid', message: 'A senha precisa de pelo menos 8 caracteres.' });
    const row = db.prepare('SELECT id FROM users WHERE id = ?').get(id) as { id: string } | undefined;
    if (!row) return reply.code(404).send({ error: 'not_found', message: 'Pessoa não encontrada.' });
    const hash = await hashPassword(body.data.password);
    db.transaction(() => {
      db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(hash, id);
      if (body.data.clearTotp !== false) db.prepare('UPDATE users SET totp_secret = NULL, totp_pending = NULL WHERE id = ?').run(id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    })();
    return { ok: true };
  });

  // ---------- convites ----------
  app.post('/v1/admin/invites', { preHandler: app.requireAdmin }, async (req) => {
    const days = Math.min(30, Math.max(1, Number((req.body as { days?: number } | null)?.days ?? 7)));
    const code = newInviteCode();
    const now = Date.now();
    db.prepare('INSERT INTO invites (code, created_by, created_at, expires_at) VALUES (?, ?, ?, ?)').run(code, req.user.id, now, now + days * 86_400_000);
    return { code, expiresAt: now + days * 86_400_000 };
  });

  app.get('/v1/admin/invites', { preHandler: app.requireAdmin }, async () => {
    const rows = db.prepare('SELECT code, created_at, expires_at, used_by, used_at FROM invites ORDER BY created_at DESC LIMIT 50').all() as InviteRow[];
    return { invites: rows.map((r) => ({ code: r.code, createdAt: r.created_at, expiresAt: r.expires_at, usedBy: r.used_by, usedAt: r.used_at })) };
  });

  app.delete('/v1/admin/invites/:code', { preHandler: app.requireAdmin }, async (req) => {
    db.prepare('DELETE FROM invites WHERE code = ? AND used_by IS NULL').run((req.params as { code: string }).code);
    return { ok: true };
  });

  // ---------- backup ----------
  app.get('/v1/admin/backups', { preHandler: app.requireAdmin }, async () => ({ backups: listBackups(config.dataDir, config.backup.dir) }));

  app.post('/v1/admin/backups', { preHandler: app.requireAdmin }, async () => {
    const info = await runBackup(db, config);
    return info;
  });

  /** Tamanho total de dados, para a tela de administração. */
  app.get('/v1/admin/storage', { preHandler: app.requireAdmin }, async () => {
    const dirSize = (dir: string): number => {
      if (!fs.existsSync(dir)) return 0;
      return fs.readdirSync(dir, { withFileTypes: true }).reduce((a, e) => {
        const p = path.join(dir, e.name);
        return a + (e.isDirectory() ? dirSize(p) : fs.statSync(p).size);
      }, 0);
    };
    // por tipo: arquivos das pessoas (aparelho → servidor) e o catálogo compartilhado, pelo que o banco registra
    const byType: Record<StorageKind, { bytes: number; count: number }> = {
      books: { bytes: 0, count: 0 },
      audiobooks: { bytes: 0, count: 0 },
      comics: { bytes: 0, count: 0 },
      other: { bytes: 0, count: 0 },
    };
    const rows = [
      ...(db.prepare('SELECT filename, mime, size FROM files').all() as { filename: string; mime: string; size: number }[]),
      ...(db.prepare('SELECT filename, mime, size FROM library_books').all() as { filename: string; mime: string; size: number }[]),
    ];
    for (const r of rows) {
      const k = byType[storageKind(r.filename, r.mime)];
      k.bytes += r.size;
      k.count++;
    }
    return {
      files: dirSize(path.join(config.dataDir, 'files')),
      library: dirSize(path.join(config.dataDir, 'library')),
      backups: dirSize(config.backup.dir),
      byType,
    };
  });
}
