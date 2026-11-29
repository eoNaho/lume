import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { computeStats, periodStart, type Period } from '../stats.js';
import { DAY_RE, utcToday } from '../types.js';

const Query = z.object({
  today: z.string().regex(DAY_RE).optional(),
  period: z.enum(['week', 'month', 'year', 'all']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export default async function statsRoutes(app: FastifyInstance) {
  const { db } = app;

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
          WHERE u.disabled = 0 AND (u.share = 1 OR u.id = ?)
          ORDER BY a.at DESC LIMIT ?`,
      )
      .all(req.user.id, q.data.limit ?? 30) as {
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
