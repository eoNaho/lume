import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

/** Quanto tempo um relatório fica guardado e quantos ficam no máximo, para a tabela não crescer sem fim. */
export const DIAGNOSTICS_KEEP_DAYS = 30;
export const DIAGNOSTICS_KEEP_ROWS = 500;

const entry = z.object({
  at: z.string().max(40),
  area: z.string().max(120),
  message: z.string().max(1200),
  stack: z.string().max(1200).optional(),
});

const body = z.object({
  version: z.string().max(40).default(''),
  platform: z.string().max(160).default(''),
  logs: z.array(entry).min(1).max(80),
});

interface Row {
  id: string;
  user_id: string;
  username: string | null;
  app_version: string;
  platform: string;
  logs: string;
  created_at: number;
}

/**
 * Diagnóstico enviado pelo app quando a pessoa toca em "Enviar ao meu servidor" (nunca sozinho).
 * O app já tira tokens e senhas do texto antes de guardar; aqui só se limita o tamanho. Só admins leem.
 */
export default async function diagnosticsRoutes(app: FastifyInstance) {
  const { db } = app;

  const prune = (now: number) => {
    db.prepare('DELETE FROM diagnostics WHERE created_at < ?').run(now - DIAGNOSTICS_KEEP_DAYS * 86_400_000);
    db.prepare('DELETE FROM diagnostics WHERE id NOT IN (SELECT id FROM diagnostics ORDER BY created_at DESC LIMIT ?)').run(DIAGNOSTICS_KEEP_ROWS);
  };

  app.post('/v1/diagnostics', { preHandler: app.authenticate, config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = body.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Relatório inválido.' });
    const now = Date.now();
    const id = randomUUID();
    db.prepare('INSERT INTO diagnostics (id, user_id, app_version, platform, logs, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      req.user.id,
      parsed.data.version,
      parsed.data.platform,
      JSON.stringify(parsed.data.logs),
      now,
    );
    prune(now);
    return reply.code(201).send({ id });
  });

  app.get('/v1/admin/diagnostics', { preHandler: app.requireAdmin }, async () => {
    const rows = db
      .prepare(
        `SELECT d.id, d.user_id, u.username, d.app_version, d.platform, d.logs, d.created_at
           FROM diagnostics d LEFT JOIN users u ON u.id = d.user_id
          ORDER BY d.created_at DESC LIMIT 50`,
      )
      .all() as Row[];
    return {
      reports: rows.map((r) => ({
        id: r.id,
        username: r.username ?? '',
        version: r.app_version,
        platform: r.platform,
        createdAt: r.created_at,
        logs: JSON.parse(r.logs) as z.infer<typeof entry>[],
      })),
    };
  });

  app.delete('/v1/admin/diagnostics/:id', { preHandler: app.requireAdmin }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const res = db.prepare('DELETE FROM diagnostics WHERE id = ?').run(id);
    if (res.changes === 0) return reply.code(404).send({ error: 'not_found', message: 'Relatório não encontrado.' });
    return { ok: true };
  });
}
