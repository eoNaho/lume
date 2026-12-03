import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { computeStats, periodStart, type Period } from '../stats.js';
import { DAY_RE, utcToday } from '../types.js';
import { randomUUID } from 'node:crypto';

const Query = z.object({
  today: z.string().regex(DAY_RE).optional(),
  period: z.enum(['week', 'month', 'year', 'all']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  types: z.enum(['all']).optional(),
});

export default async function statsRoutes(app: FastifyInstance) {
  const { db } = app;

  const preferences = (id: string) => {
    const row = db.prepare('SELECT books, reviews, goals FROM feed_preferences WHERE user_id = ?').get(id) as { books: number; reviews: number; goals: number } | undefined;
    return { books: row?.books === 1, reviews: row?.reviews === 1, goals: row?.goals === 1 };
  };
  app.get('/v1/feed/preferences', { preHandler: app.authenticate }, async (req) => ({ preferences: preferences(req.user.id) }));
  app.patch('/v1/feed/preferences', { preHandler: app.authenticate }, async (req, reply) => {
    const input = z.object({ books: z.boolean(), reviews: z.boolean(), goals: z.boolean() }).strict().safeParse(req.body);
    if (!input.success) return reply.code(400).send({ error: 'invalid', message: 'Preferências inválidas.' });
    const p = input.data;
    db.prepare('INSERT INTO feed_preferences (user_id, books, reviews, goals) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET books=excluded.books, reviews=excluded.reviews, goals=excluded.goals').run(req.user.id, Number(p.books), Number(p.reviews), Number(p.goals));
    return { preferences: p };
  });
  app.post('/v1/feed/posts', { preHandler: app.authenticate }, async (req, reply) => {
    const input = z.discriminatedUnion('type', [
      z.object({ type: z.literal('book_added'), title: z.string().trim().min(1).max(120), author: z.string().trim().max(80) }),
      z.object({ type: z.literal('review'), title: z.string().trim().min(1).max(120), author: z.string().trim().max(80), text: z.string().trim().min(1).max(4000) }),
      z.object({ type: z.literal('goal'), text: z.string().trim().min(1).max(280) }),
    ]).safeParse(req.body);
    if (!input.success) return reply.code(400).send({ error: 'invalid', message: 'Publicação inválida.' });
    const p = preferences(req.user.id);
    const allowed = input.data.type === 'book_added' ? p.books : input.data.type === 'review' ? p.reviews : p.goals;
    if (!allowed) return reply.code(403).send({ error: 'sharing_disabled', message: 'Ative o compartilhamento deste tipo antes de publicar.' });
    const { type, ...payload } = input.data;
    db.prepare('INSERT INTO activity (user_id, type, ref, payload, at) VALUES (?, ?, ?, ?, ?)').run(req.user.id, type, randomUUID(), JSON.stringify(payload), Date.now());
    return reply.code(201).send({ ok: true });
  });
  app.delete('/v1/feed/posts/:id', { preHandler: app.authenticate }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isSafeInteger(id) || id < 1) return reply.code(400).send({ error: 'invalid', message: 'Publicação inválida.' });
    const result = db.prepare('DELETE FROM activity WHERE id = ? AND user_id = ?').run(id, req.user.id);
    return result.changes ? { ok: true } : reply.code(404).send({ error: 'not_found', message: 'Publicação não encontrada.' });
  });

  /** Minhas horas, sequência e metas. O app manda `today` com o dia local dele. */
  app.get('/v1/stats/me', { preHandler: app.authenticate }, async (req, reply) => {
    const q = Query.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Parâmetros inválidos.' });
    return computeStats(db, req.user.id, q.data.today ?? utcToday());
  });

  /**
   * Placar. Só entra quem deixou "compartilhar atividade" ligado; você sempre vê a si mesmo.
   * Pessoas sem leitura no período aparecem com 0 para o placar ficar completo.
   */
  app.get('/v1/leaderboard', { preHandler: app.authenticate }, async (req, reply) => {
    const q = Query.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Parâmetros inválidos.' });
    const today = q.data.today ?? utcToday();
    const period: Period = q.data.period ?? 'week';
    const from = periodStart(period, today);

    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.avatar_color,
                COALESCE(SUM(r.minutes), 0) AS minutes, COALESCE(SUM(r.pages), 0) AS pages,
                COUNT(DISTINCT CASE WHEN r.minutes > 0 THEN r.day END) AS active_days
           FROM users u
           LEFT JOIN reading_days r ON r.user_id = u.id AND r.day >= ? AND r.day <= ?
          WHERE u.disabled = 0 AND (u.share = 1 OR u.id = ?)
          GROUP BY u.id
          ORDER BY minutes DESC, u.display_name ASC`,
      )
      .all(from, today, req.user.id) as {
      id: string;
      username: string;
      display_name: string;
      avatar_color: string;
      minutes: number;
      pages: number;
      active_days: number;
    }[];

    return {
      period,
      from,
      to: today,
      entries: rows.map((r, i) => ({
        rank: i + 1,
        userId: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarColor: r.avatar_color,
        minutes: r.minutes,
        pages: r.pages,
        activeDays: r.active_days,
        streak: computeStats(db, r.id, today).streak,
        me: r.id === req.user.id,
      })),
    };
  });

  /** Atividade recente de quem compartilha (livros terminados). */
  app.get('/v1/feed', { preHandler: app.authenticate }, async (req, reply) => {
    const q = Query.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Parâmetros inválidos.' });
    const rows = db
      .prepare(
        `SELECT a.id, a.type, a.payload, a.at, u.id AS user_id, u.display_name, u.avatar_color
           FROM activity a JOIN users u ON u.id = a.user_id
           LEFT JOIN feed_preferences p ON p.user_id = u.id
          WHERE u.disabled = 0 AND (? = 1 OR a.type = 'book_finished') AND (u.id = ? OR (u.share = 1 AND (a.type = 'book_finished' OR (a.type = 'book_added' AND p.books = 1) OR (a.type = 'review' AND p.reviews = 1) OR (a.type = 'goal' AND p.goals = 1))))
          ORDER BY a.at DESC LIMIT ?`,
      )
      .all(q.data.types === 'all' ? 1 : 0, req.user.id, q.data.limit ?? 30) as {
      id: number;
      type: string;
      payload: string;
      at: number;
      user_id: string;
      display_name: string;
      avatar_color: string;
    }[];
    return {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        at: r.at,
        payload: JSON.parse(r.payload),
        user: { id: r.user_id, displayName: r.display_name, avatarColor: r.avatar_color, me: r.user_id === req.user.id },
      })),
    };
  });
}
