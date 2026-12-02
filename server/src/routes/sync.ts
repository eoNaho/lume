import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { nextSeq, type DB } from '../db.js';
import { DAY_RE } from '../types.js';

const Doc = z.object({
  collection: z.string().min(1).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  id: z.string().min(1).max(200),
  json: z.string().max(512 * 1024),
  updatedAt: z.number().int().nonnegative(),
  deleted: z.boolean(),
});
const PushBody = z.object({ docs: z.array(Doc).max(500) });

interface Applied {
  collection: string;
  id: string;
  data: unknown;
  deleted: boolean;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Projeta os docs que o servidor entende (sessões de leitura, livros terminados) nas tabelas de estatística. */
function project(db: DB, userId: string, d: Applied) {
  const rec = asRecord(d.data);
  if (d.collection === 'sessions') {
    const { day, bookId, minutes, pages, deviceId } = rec;
    const device = typeof deviceId === 'string' && deviceId ? deviceId : 'default';
    if (d.deleted || typeof day !== 'string' || !DAY_RE.test(day) || typeof bookId !== 'string') {
      // remove o que este doc tinha projetado
      db.prepare('DELETE FROM reading_days WHERE user_id = ? AND day = ? AND book_id = ? AND device_id = ?').run(
        userId,
        typeof day === 'string' ? day : '',
        typeof bookId === 'string' ? bookId : '',
        device,
      );
      return;
    }
    db.prepare(
      `INSERT INTO reading_days (user_id, day, book_id, device_id, minutes, pages) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, day, book_id, device_id) DO UPDATE SET minutes = excluded.minutes, pages = excluded.pages`,
    ).run(userId, day, bookId, device, Math.max(0, Math.min(24 * 60, Math.round(Number(minutes) || 0))), Math.max(0, Math.round(Number(pages) || 0)));
    return;
  }

  if (d.collection === 'books' && !d.deleted && typeof rec.finishedAt === 'number') {
    db.prepare('INSERT OR IGNORE INTO activity (user_id, type, ref, payload, at) VALUES (?, ?, ?, ?, ?)').run(
      userId,
      'book_finished',
      d.id,
      JSON.stringify({ title: String(rec.title ?? '').slice(0, 120), author: String(rec.author ?? '').slice(0, 80) }),
      rec.finishedAt,
    );
  }
}

const PAGE = 500;

export default async function syncRoutes(app: FastifyInstance) {
  const { db } = app;

  const getExisting = db.prepare('SELECT updated_at FROM docs WHERE user_id = ? AND collection = ? AND id = ?');
  const upsert = db.prepare(
    `INSERT INTO docs (user_id, collection, id, data, updated_at, deleted, seq) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted, seq = excluded.seq`,
  );

  /**
   * Envia alterações. Conflito: vence o maior `updatedAt` (empate: o que chegou por último).
   * Responde quais docs foram aceitos; o cliente baixa o resto no próximo pull.
   */
  app.post('/v1/sync/push', { preHandler: app.authenticate, bodyLimit: 8 * 1024 * 1024 }, async (req, reply) => {
    const parsed = PushBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Lote inválido.' });
    const userId = req.user.id;

    let accepted = 0;
    let skipped = 0;
    db.transaction(() => {
      for (const doc of parsed.data.docs) {
        let data: unknown;
        try {
          data = JSON.parse(doc.json);
        } catch {
          skipped++;
          continue;
        }
        const existing = getExisting.get(userId, doc.collection, doc.id) as { updated_at: number } | undefined;
        if (existing && existing.updated_at > doc.updatedAt) {
          skipped++;
          continue;
        }
        upsert.run(userId, doc.collection, doc.id, doc.json, doc.updatedAt, doc.deleted ? 1 : 0, nextSeq(db));
        project(db, userId, { collection: doc.collection, id: doc.id, data, deleted: doc.deleted });
        accepted++;
      }
    })();
    return { accepted, skipped };
  });

  /** Baixa alterações depois do cursor (um número de sequência por usuário). */
  app.get('/v1/sync/pull', { preHandler: app.authenticate }, async (req) => {
    const q = req.query as { cursor?: string };
    const after = Number(q.cursor) > 0 ? Number(q.cursor) : 0;
    const rows = db
      .prepare('SELECT collection, id, data, updated_at, deleted, seq FROM docs WHERE user_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?')
      .all(req.user.id, after, PAGE) as { collection: string; id: string; data: string; updated_at: number; deleted: number; seq: number }[];
    return {
      docs: rows.map((r) => ({ collection: r.collection, id: r.id, json: r.data, updatedAt: r.updated_at, deleted: r.deleted === 1 })),
      cursor: rows.length ? String(rows[rows.length - 1].seq) : q.cursor ?? null,
      hasMore: rows.length === PAGE,
    };
  });
}
