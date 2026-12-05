import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  DUMMY_HASH,
  hashPassword,
  hashToken,
  newToken,
  randomTotpSecret,
  totpOtpauth,
  verifyPassword,
  verifyTotp,
} from '../security.js';
import { toPublic, type PublicUser } from '../types.js';

const username = z
  .string()
  .trim()
  .min(3)
  .max(24)
  .regex(/^[a-zA-Z0-9_.-]+$/, 'Use letras, números, ponto, hífen ou sublinhado.');
const password = z.string().min(8, 'A senha precisa de pelo menos 8 caracteres.').max(200);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const Register = z.object({
  username,
  password,
  displayName: z.string().trim().min(1).max(40).optional(),
  invite: z.string().trim().max(40).optional(),
  deviceName: z.string().trim().max(60).optional(),
});
const Login = z.object({
  username: z.string().trim().max(60),
  password: z.string().max(200),
  deviceName: z.string().trim().max(60).optional(),
  totp: z.string().trim().max(8).optional(),
  ticket: z.string().trim().max(200).optional(),
});
const PatchMe = z.object({ displayName: z.string().trim().min(1).max(40).optional(), avatarColor: color.optional(), share: z.boolean().optional() });
const ChangePassword = z.object({ current: z.string().max(200), next: password });

interface UserRow {
  id: string;
  username: string;
  display_name: string;
  pass_hash: string;
  avatar_color: string;
  share: number;
  is_admin: number;
  disabled: number;
  totp_secret?: string | null;
  totp_pending?: string | null;
}

const fromRow = (r: UserRow): PublicUser => ({
  id: r.id,
  username: r.username,
  displayName: r.display_name,
  avatarColor: r.avatar_color,
  share: r.share === 1,
  isAdmin: r.is_admin === 1,
  totpEnabled: !!r.totp_secret,
});

const AVATAR_COLORS = ['#C8372D', '#E0A458', '#9DB3CF', '#D9CFC0', '#7C9A6E', '#A8231C'];

export default async function authRoutes(app: FastifyInstance) {
  const { db, config } = app;
  /** Tickets de 2FA: senha já conferida, falta o código. Somem em 5 min. */
  const totpTickets = new Map<string, { userId: string; expiresAt: number }>();
  const sweepTickets = () => {
    const now = Date.now();
    for (const [id, t] of totpTickets) if (t.expiresAt <= now) totpTickets.delete(id);
  };

  const issueSession = (userId: string, deviceName: string) => {
    const token = newToken();
    const now = Date.now();
    db.prepare('INSERT INTO sessions (id, user_id, token_hash, device_name, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      randomUUID(),
      userId,
      hashToken(token),
      deviceName,
      now,
      now,
      now + config.sessionDays * 86_400_000,
    );
    return token;
  };

  // ---------- cadastro ----------
  app.post('/v1/auth/register', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = Register.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    const { username: name, password: pw, displayName, invite, deviceName } = parsed.data;

    const userCount = (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
    const first = userCount === 0;

    if (!first) {
      if (config.registration === 'closed') return reply.code(403).send({ error: 'closed', message: 'Cadastros desativados neste servidor.' });
      if (config.registration === 'invite') {
        const row = db.prepare('SELECT code, expires_at, used_by FROM invites WHERE code = ?').get((invite ?? '').toUpperCase()) as
          | { code: string; expires_at: number; used_by: string | null }
          | undefined;
        if (!row || row.used_by || row.expires_at < Date.now()) {
          return reply.code(403).send({ error: 'invite', message: 'Convite inválido ou expirado.' });
        }
      }
    }

    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(name)) {
      return reply.code(409).send({ error: 'taken', message: 'Esse nome de usuário já existe.' });
    }

    const id = randomUUID();
    const now = Date.now();
    const hash = await hashPassword(pw);
    const color = AVATAR_COLORS[userCount % AVATAR_COLORS.length];

    db.transaction(() => {
      db.prepare('INSERT INTO users (id, username, display_name, pass_hash, avatar_color, share, is_admin, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)').run(
        id,
        name,
        displayName ?? name,
        hash,
        color,
        first ? 1 : 0,
        now,
      );
      if (!first && config.registration === 'invite') {
        db.prepare('UPDATE invites SET used_by = ?, used_at = ? WHERE code = ?').run(id, now, (invite ?? '').toUpperCase());
      }
    })();

    const token = issueSession(id, deviceName ?? '');
    const user = fromRow(db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow);
    return reply.code(201).send({ token, user });
  });

  // ---------- login ----------
  app.post('/v1/auth/login', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = Login.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Dados inválidos.' });
    const { username: name, password: pw, deviceName } = parsed.data;

    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(name) as UserRow | undefined;
    const ok = await verifyPassword(pw, row?.pass_hash ?? DUMMY_HASH);
    if (!row || !ok || row.disabled === 1) {
      return reply.code(401).send({ error: 'credentials', message: 'Usuário ou senha incorretos.' });
    }
    if (row.totp_secret) {
      sweepTickets();
      const ticket = newToken();
      totpTickets.set(ticket, { userId: row.id, expiresAt: Date.now() + 5 * 60_000 });
      return reply.code(202).send({ totpRequired: true, ticket });
    }
    const token = issueSession(row.id, deviceName ?? '');
    return { token, user: fromRow(row) };
  });

  app.post('/v1/auth/login/totp', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = z.object({ ticket: z.string().min(8).max(200), code: z.string().trim().min(6).max(8), deviceName: z.string().trim().max(60).optional() }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Informe o código de 6 dígitos.' });
    sweepTickets();
    const pending = totpTickets.get(parsed.data.ticket);
    if (!pending) return reply.code(401).send({ error: 'totp', message: 'O código expirou. Entre de novo com usuário e senha.' });
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(pending.userId) as UserRow | undefined;
    if (!row?.totp_secret || row.disabled === 1 || !verifyTotp(row.totp_secret, parsed.data.code)) {
      return reply.code(401).send({ error: 'totp', message: 'Código incorreto.' });
    }
    totpTickets.delete(parsed.data.ticket);
    const token = issueSession(row.id, parsed.data.deviceName ?? '');
    return { token, user: fromRow(row) };
  });

  app.post('/v1/auth/logout', { preHandler: app.authenticate }, async (req) => {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(req.user.sessionId);
    return { ok: true };
  });

  // ---------- aparelhos conectados ----------
  app.get('/v1/auth/sessions', { preHandler: app.authenticate }, async (req) => {
    const rows = db
      .prepare('SELECT id, device_name, created_at, last_seen_at FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC')
      .all(req.user.id, Date.now()) as { id: string; device_name: string; created_at: number; last_seen_at: number }[];
    return {
      sessions: rows.map((r) => ({ id: r.id, deviceName: r.device_name, createdAt: r.created_at, lastSeenAt: r.last_seen_at, current: r.id === req.user.sessionId })),
    };
  });

  app.delete('/v1/auth/sessions/:id', { preHandler: app.authenticate }, async (req) => {
    const { id } = req.params as { id: string };
    db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(id, req.user.id);
    return { ok: true };
  });

  // ---------- perfil ----------
  app.get('/v1/me', { preHandler: app.authenticate }, async (req) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id) as UserRow;
    return { user: fromRow(row) };
  });

  app.patch('/v1/me', { preHandler: app.authenticate }, async (req, reply) => {
    const parsed = PatchMe.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Dados inválidos.' });
    const { displayName, avatarColor, share } = parsed.data;
    db.prepare(
      'UPDATE users SET display_name = COALESCE(?, display_name), avatar_color = COALESCE(?, avatar_color), share = COALESCE(?, share) WHERE id = ?',
    ).run(displayName ?? null, avatarColor ?? null, share === undefined ? null : share ? 1 : 0, req.user.id);
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id) as UserRow;
    return { user: fromRow(row) };
  });

  app.post('/v1/me/password', { preHandler: app.authenticate, config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = ChangePassword.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: parsed.error.issues[0]?.message ?? 'Dados inválidos.' });
    const row = db.prepare('SELECT pass_hash FROM users WHERE id = ?').get(req.user.id) as { pass_hash: string };
    if (!(await verifyPassword(parsed.data.current, row.pass_hash))) {
      return reply.code(403).send({ error: 'credentials', message: 'A senha atual está incorreta.' });
    }
    const newHash = await hashPassword(parsed.data.next);
    db.transaction(() => {
      db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(newHash, req.user.id);
      // encerra os outros aparelhos
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(req.user.id, req.user.sessionId);
    })();
    return { ok: true };
  });

  app.post('/v1/me/totp/start', { preHandler: app.authenticate, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const row = db.prepare('SELECT totp_secret FROM users WHERE id = ?').get(req.user.id) as { totp_secret: string | null };
    if (row.totp_secret) return reply.code(409).send({ error: 'totp', message: 'A verificação em duas etapas já está ligada.' });
    const secret = randomTotpSecret();
    db.prepare('UPDATE users SET totp_pending = ? WHERE id = ?').run(secret, req.user.id);
    return { secret, otpauth: totpOtpauth(req.user.username, secret) };
  });

  app.post('/v1/me/totp/confirm', { preHandler: app.authenticate, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = z.object({ code: z.string().trim().min(6).max(8) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Informe o código de 6 dígitos.' });
    const row = db.prepare('SELECT totp_pending FROM users WHERE id = ?').get(req.user.id) as { totp_pending: string | null };
    if (!row.totp_pending) return reply.code(400).send({ error: 'totp', message: 'Comece a configuração de novo.' });
    if (!verifyTotp(row.totp_pending, parsed.data.code)) return reply.code(401).send({ error: 'totp', message: 'Código incorreto.' });
    db.prepare('UPDATE users SET totp_secret = totp_pending, totp_pending = NULL WHERE id = ?').run(req.user.id);
    return { ok: true };
  });

  app.post('/v1/me/totp/disable', { preHandler: app.authenticate, config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = z.object({ password: z.string().max(200), code: z.string().trim().min(6).max(8) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Informe a senha e o código.' });
    const row = db.prepare('SELECT pass_hash, totp_secret FROM users WHERE id = ?').get(req.user.id) as { pass_hash: string; totp_secret: string | null };
    if (!row.totp_secret) return { ok: true };
    if (!(await verifyPassword(parsed.data.password, row.pass_hash)) || !verifyTotp(row.totp_secret, parsed.data.code)) {
      return reply.code(403).send({ error: 'credentials', message: 'Senha ou código incorretos.' });
    }
    db.prepare('UPDATE users SET totp_secret = NULL, totp_pending = NULL WHERE id = ?').run(req.user.id);
    return { ok: true };
  });
}
