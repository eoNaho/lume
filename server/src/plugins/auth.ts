import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import { hashToken } from '../security.js';
import type { AuthUser } from '../types.js';

interface Row {
  session_id: string;
  last_seen_at: number;
  id: string;
  username: string;
  display_name: string;
  avatar_color: string;
  share: number;
  is_admin: number;
}

/** Lê "Authorization: Bearer <token>", confere a sessão e põe o usuário em `req.user`. */
export default fp(async (app: FastifyInstance) => {
  const find = app.db.prepare(
    `SELECT s.id AS session_id, s.last_seen_at, u.id, u.username, u.display_name, u.avatar_color, u.share, u.is_admin
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND u.disabled = 0`,
  );
  const touch = app.db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?');

  app.decorateRequest('user', undefined as unknown as AuthUser);

  app.decorate('authenticate', async (req: FastifyRequest, reply: FastifyReply) => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return reply.code(401).send({ error: 'unauthorized', message: 'Faça login.' });

    const now = Date.now();
    const row = find.get(hashToken(token), now) as Row | undefined;
    if (!row) return reply.code(401).send({ error: 'unauthorized', message: 'Sessão inválida ou expirada.' });

    if (now - row.last_seen_at > 5 * 60_000) touch.run(now, row.session_id);
    req.user = {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      avatarColor: row.avatar_color,
      share: row.share === 1,
      isAdmin: row.is_admin === 1,
      sessionId: row.session_id,
    };
  });

  app.decorate('requireAdmin', async (req: FastifyRequest, reply: FastifyReply) => {
    await app.authenticate(req, reply);
    if (reply.sent) return;
    if (!req.user.isAdmin) return reply.code(403).send({ error: 'forbidden', message: 'Só administradores.' });
  });
});
