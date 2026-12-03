import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { nextSeq } from '../db.js';
import { partialMd5OfFile } from '../kosync/partialMd5.js';
import { DUMMY_HASH, hashPassword, verifyPassword } from '../security.js';

/**
 * Sincronização de progresso com o KOReader (protocolo "kosync", o do plugin de sincronização dele).
 * No KOReader: Ferramentas → Sincronização de progresso → Servidor personalizado → https://<servidor>/kosync,
 * com o usuário do Lume e a senha do KOReader definida no app (Ajustes → Conta e servidor).
 *
 * O KOReader manda MD5(senha) em `x-auth-key`; por isso esta senha é separada da do Lume (que é guardada com scrypt).
 * Guardamos scrypt(MD5(senha)).
 *
 * KOReader → Lume: a porcentagem vira o progresso do livro correspondente (reconhecido pelo arquivo).
 * Lume → KOReader: em PDF/CBZ pela página; no EPUB o KOReader usa uma posição interna (xpointer) que o Lume não tem,
 * então devolvemos a última posição do próprio KOReader (vários KOReader continuam sincronizando entre si).
 */

const ProgressBody = z.object({
  document: z.string().regex(/^[a-f0-9]{32}$/i),
  progress: z.string().max(1000),
  percentage: z.number().min(0).max(1),
  device: z.string().max(100).default(''),
  device_id: z.string().max(100).default(''),
});
const KeyBody = z.object({ password: z.string().min(8).max(200) });

const WINDOW_MS = 60_000;
const MAX_FAILS = 10;
const JSON_TYPE = 'application/vnd.koreader.v1+json';

const md5 = (s: string) => createHash('md5').update(s).digest('hex');

export default async function kosyncRoutes(app: FastifyInstance) {
  const { db, config, library: store } = app;
  const fails = new Map<string, number[]>();

  // ---------- senha do KOReader, definida pelo app ----------

  app.get('/v1/kosync/key', { preHandler: app.authenticate }, async (req) => {
    const row = db.prepare('SELECT created_at FROM kosync_keys WHERE user_id = ?').get(req.user.id) as { created_at: number } | undefined;
    return { enabled: !!row, createdAt: row?.created_at ?? null, username: req.user.username };
  });

  app.put('/v1/kosync/key', { preHandler: app.authenticate, config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = KeyBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'A senha do KOReader precisa de ao menos 8 caracteres.' });
    const hash = await hashPassword(md5(parsed.data.password));
    db.prepare(
      `INSERT INTO kosync_keys (user_id, key_hash, created_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET key_hash = excluded.key_hash, created_at = excluded.created_at`,
    ).run(req.user.id, hash, Date.now());
    return { enabled: true };
  });

  app.delete('/v1/kosync/key', { preHandler: app.authenticate }, async (req) => {
    db.prepare('DELETE FROM kosync_keys WHERE user_id = ?').run(req.user.id);
    return { enabled: false };
  });

  // ---------- protocolo do KOReader ----------

  const recentFails = (ip: string, now: number) => {
    const list = (fails.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
    if (list.length) fails.set(ip, list);
    else fails.delete(ip);
    return list;
  };

  /** Confere x-auth-user / x-auth-key. Devolve o id do usuário, ou responde e devolve null. */
  const auth = async (req: FastifyRequest, reply: FastifyReply): Promise<string | null> => {
    const now = Date.now();
    if (recentFails(req.ip, now).length >= MAX_FAILS) {
      await reply.code(429).header('Retry-After', '60').send({ message: 'Muitas tentativas. Espere um minuto.' });
      return null;
    }
    const user = String(req.headers['x-auth-user'] ?? '');
    const key = String(req.headers['x-auth-key'] ?? '').toLowerCase();
    const row = user
      ? (db.prepare('SELECT u.id, u.disabled, k.key_hash FROM users u JOIN kosync_keys k ON k.user_id = u.id WHERE u.username = ?').get(user) as
          | { id: string; disabled: number; key_hash: string }
          | undefined)
      : undefined;
    const ok = await verifyPassword(key, row?.key_hash ?? DUMMY_HASH);
    if (!row || !ok || row.disabled === 1) {
      fails.set(req.ip, [...recentFails(req.ip, now), now]);
      await reply.code(401).header('Content-Type', JSON_TYPE).send({ code: 2001, message: 'Unauthorized' });
      return null;
    }
    return row.id;
  };

  /** Guarda o partial MD5 de cada arquivo (pelo sha256), calculando só o que falta. */
  const cacheHash = (sha256: string, file: string) => {
    if (db.prepare('SELECT 1 FROM kosync_hashes WHERE sha256 = ?').get(sha256)) return;
    if (!fs.existsSync(file)) return;
    db.prepare('INSERT OR IGNORE INTO kosync_hashes (sha256, md5) VALUES (?, ?)').run(sha256, partialMd5OfFile(file));
  };

  /** Livro do Lume (id) que corresponde ao documento do KOReader, pelos arquivos da pessoa ou do catálogo. */
  const resolveBook = (userId: string, document: string): string | null => {
    const files = db.prepare('SELECT book_id, sha256 FROM files WHERE user_id = ?').all(userId) as { book_id: string; sha256: string }[];
    for (const f of files) cacheHash(f.sha256, path.join(config.dataDir, 'files', userId, f.book_id));
    const own = db
      .prepare('SELECT f.book_id FROM files f JOIN kosync_hashes h ON h.sha256 = f.sha256 WHERE f.user_id = ? AND h.md5 = ?')
      .get(userId, document) as { book_id: string } | undefined;
    if (own) return own.book_id;

    const lib = db.prepare('SELECT id, sha256 FROM library_books').all() as { id: string; sha256: string }[];
    for (const b of lib) cacheHash(b.sha256, store.fileOf(b.id));
    const shared = db.prepare('SELECT b.id FROM library_books b JOIN kosync_hashes h ON h.sha256 = b.sha256 WHERE h.md5 = ?').get(document) as
      | { id: string }
      | undefined;
    if (!shared) return null;
    const mine = db
      .prepare("SELECT id FROM docs WHERE user_id = ? AND collection = 'books' AND deleted = 0 AND json_extract(data, '$.libraryId') = ?")
      .get(userId, shared.id) as { id: string } | undefined;
    return mine?.id ?? null;
  };

  const readBook = (userId: string, bookId: string) => {
    const row = db.prepare("SELECT data FROM docs WHERE user_id = ? AND collection = 'books' AND id = ? AND deleted = 0").get(userId, bookId) as
      | { data: string }
      | undefined;
    if (!row) return null;
    const b = JSON.parse(row.data) as { pages?: number; read?: number; lastReadAt?: number; format?: string };
    const p = db.prepare("SELECT data FROM docs WHERE user_id = ? AND collection = 'progress' AND id = ? AND deleted = 0").get(userId, bookId) as
      | { data: string }
      | undefined;
    const prog = p ? (JSON.parse(p.data) as { read?: number; lastReadAt?: number }) : null;
    const useProg = prog && (prog.lastReadAt ?? 0) > (b.lastReadAt ?? 0);
    return {
      pages: Number(b.pages) || 0,
      read: Number(useProg ? prog.read : b.read) || 0,
      lastReadAt: Number(useProg ? prog.lastReadAt : b.lastReadAt) || 0,
      format: String(b.format ?? ''),
    };
  };

  const send = (reply: FastifyReply, code: number, body: unknown) => reply.code(code).header('Content-Type', JSON_TYPE).send(body);

  app.post('/kosync/users/create', async (_req, reply) =>
    send(reply, 403, { code: 2005, message: 'Crie a conta no app Lume e defina a senha do KOReader em Ajustes → Conta e servidor.' }),
  );

  app.get('/kosync/users/auth', async (req, reply) => {
    if (!(await auth(req, reply))) return;
    return send(reply, 200, { authorized: 'OK' });
  });

  app.put('/kosync/syncs/progress', async (req, reply) => {
    const userId = await auth(req, reply);
    if (!userId) return;
    const parsed = ProgressBody.safeParse(req.body);
    if (!parsed.success) return send(reply, 400, { code: 2003, message: 'Invalid request' });
    const b = parsed.data;
    const document = b.document.toLowerCase();
    const now = Date.now();
    db.prepare(
      `INSERT INTO kosync_progress (user_id, document, progress, percentage, device, device_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, document) DO UPDATE SET progress = excluded.progress, percentage = excluded.percentage,
         device = excluded.device, device_id = excluded.device_id, timestamp = excluded.timestamp`,
    ).run(userId, document, b.progress, b.percentage, b.device, b.device_id, now);

    // leva a posição para o livro do Lume, se ele existir e tiver o total de páginas
    const bookId = resolveBook(userId, document);
    const book = bookId ? readBook(userId, bookId) : null;
    if (bookId && book && book.pages > 0) {
      const read = Math.max(0, Math.min(book.pages, Math.round(b.percentage * book.pages)));
      const existing = db.prepare("SELECT updated_at FROM docs WHERE user_id = ? AND collection = 'progress' AND id = ?").get(userId, bookId) as
        | { updated_at: number }
        | undefined;
      if (!existing || existing.updated_at < now) {
        db.prepare(
          `INSERT INTO docs (user_id, collection, id, data, updated_at, deleted, seq) VALUES (?, 'progress', ?, ?, ?, 0, ?)
           ON CONFLICT(user_id, collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, deleted = 0, seq = excluded.seq`,
        ).run(userId, bookId, JSON.stringify({ id: bookId, read, lastReadAt: now }), now, nextSeq(db));
      }
    }
    return send(reply, 200, { document, timestamp: Math.floor(now / 1000) });
  });

  app.get('/kosync/syncs/progress/:document', async (req, reply) => {
    const userId = await auth(req, reply);
    if (!userId) return;
    const document = String((req.params as { document: string }).document).toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(document)) return send(reply, 400, { code: 2004, message: 'Invalid document' });
    const ko = db.prepare('SELECT progress, percentage, device, device_id, timestamp FROM kosync_progress WHERE user_id = ? AND document = ?').get(userId, document) as
      | { progress: string; percentage: number; device: string; device_id: string; timestamp: number }
      | undefined;

    // a leitura mais recente no Lume vale para PDF e CBZ (a página é a mesma nos dois lados)
    const bookId = resolveBook(userId, document);
    const book = bookId ? readBook(userId, bookId) : null;
    if (book && book.pages > 0 && book.read > 0 && (book.format === 'pdf' || book.format === 'cbz') && book.lastReadAt > (ko?.timestamp ?? 0)) {
      return send(reply, 200, {
        document,
        progress: String(Math.max(1, Math.min(book.pages, book.read))),
        percentage: Math.min(1, book.read / book.pages),
        device: 'Lume',
        device_id: 'lume',
        timestamp: Math.floor(book.lastReadAt / 1000),
      });
    }
    if (!ko) return send(reply, 200, {});
    return send(reply, 200, { document, progress: ko.progress, percentage: ko.percentage, device: ko.device, device_id: ko.device_id, timestamp: Math.floor(ko.timestamp / 1000) });
  });
}
