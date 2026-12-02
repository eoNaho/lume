import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { runBackup, listBackups } from '../backup.js';
import { newInviteCode } from '../security.js';

interface AdminUserRow {
  id: string;
  username: string;
  display_name: string;
  is_admin: number;
  disabled: number;
  created_at: number;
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

export default async function adminRoutes(app: FastifyInstance) {
  const { db, config } = app;

  app.get('/v1/admin/users', { preHandler: app.requireAdmin }, async () => {
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.is_admin, u.disabled, u.created_at,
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
    return { files: dirSize(path.join(config.dataDir, 'files')), backups: dirSize(config.backup.dir) };
  });
}
