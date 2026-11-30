import fs from 'node:fs';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { booksFeed, facetsFeed, openSearchXml, rootFeed, tokenLinks } from '../library/opdsFeed.js';
import { DUMMY_HASH, hashToken, newToken, verifyPassword } from '../security.js';
import { sendFile } from './stream.js';

const OPDS_TYPE = 'application/atom+xml;charset=utf-8';
const safeLibId = (s: string) => /^lb_[a-f0-9]{16}$/.test(s);
const listQuery = z.object({
  q: z.string().max(200).default(''),
  offset: z.coerce.number().int().min(0).default(0),
});
const PAGE = 30;
const tokenListQuery = listQuery.extend({ author: z.string().min(1).max(200).optional(), genre: z.string().min(1).max(60).optional() });

/** Tentativas erradas por IP: depois de 10 em um minuto, o IP espera. Leitores de OPDS repetem pedidos sem parar. */
const WINDOW_MS = 60_000;
const MAX_FAILS = 10;

/**
 * Catálogo compartilhado OPDS. O caminho antigo aceita Basic e o versionado aceita um token revogável.
 */
export default async function opdsRoutes(app: FastifyInstance) {
  const { db, library: store } = app;
  const fails = new Map<string, number[]>();

  const recentFails = (ip: string, now: number) => {
    const list = (fails.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
    if (list.length) fails.set(ip, list);
    else fails.delete(ip);
    return list;
  };

  const challenge = (reply: FastifyReply) =>
    reply.code(401).header('WWW-Authenticate', 'Basic realm="Lume", charset="UTF-8"').send({ error: 'unauthorized', message: 'Informe usuário e senha.' });

  /** Confere "Authorization: Basic". Devolve true se o pedido pode seguir; senão já respondeu. */
  const basicAuth = async (req: FastifyRequest, reply: FastifyReply): Promise<boolean> => {
    const now = Date.now();
    if (recentFails(req.ip, now).length >= MAX_FAILS) {
      await reply.code(429).header('Retry-After', '60').send({ error: 'rate_limit', message: 'Muitas tentativas. Espere um minuto.' });
      return false;
    }
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Basic ')) {
      await challenge(reply);
      return false;
    }
    const raw = Buffer.from(header.slice(6).trim(), 'base64').toString('utf8');
    const at = raw.indexOf(':');
    const name = at < 0 ? '' : raw.slice(0, at);
    const pass = at < 0 ? '' : raw.slice(at + 1);
    const row = name ? (db.prepare('SELECT pass_hash, disabled FROM users WHERE username = ?').get(name) as { pass_hash: string; disabled: number } | undefined) : undefined;
    const ok = await verifyPassword(pass, row?.pass_hash ?? DUMMY_HASH);
    if (!row || !ok || row.disabled === 1) {
      fails.set(req.ip, [...recentFails(req.ip, now), now]);
      await challenge(reply);
      return false;
    }
    return true;
  };

  const xml = (reply: FastifyReply, body: string, type = OPDS_TYPE) => reply.header('Content-Type', type).header('Cache-Control', 'no-store').send(body);
  const openSearchType = 'application/opensearchdescription+xml;charset=utf-8';

  app.get('/opds', async (req, reply) => {
    if (!(await basicAuth(req, reply))) return;
    return xml(reply, rootFeed(Date.now()));
  });

  app.get('/opds/opensearch.xml', async (req, reply) => {
    if (!(await basicAuth(req, reply))) return;
    return xml(reply, openSearchXml(), openSearchType);
  });

  app.get('/opds/books', async (req, reply) => {
    if (!(await basicAuth(req, reply))) return;
    const q = listQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Busca inválida.' });
    const { books, total } = store.list(q.data.q, PAGE, q.data.offset);
    return xml(reply, booksFeed(books, { q: q.data.q, offset: q.data.offset, limit: PAGE, total, now: Date.now() }));
  });

  const file = (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const row = safeLibId(id) ? store.get(id) : undefined;
    const file = row ? store.fileOf(row.id) : '';
    if (!row || !fs.existsSync(file)) return reply.code(404).send({ error: 'not_found', message: 'Arquivo não encontrado no catálogo.' });
    return sendFile(req, reply, { file, size: row.size, mime: row.mime, sha256: row.sha256, filename: row.filename });
  };

  const cover = (req: FastifyRequest, reply: FastifyReply, cache: string) => {
    const { id } = req.params as { id: string };
    const row = safeLibId(id) ? store.get(id) : undefined;
    if (!row || !row.has_cover || !fs.existsSync(store.coverOf(row.id))) return reply.code(404).send({ error: 'not_found', message: 'Sem capa.' });
    reply.header('Content-Type', row.cover_mime);
    reply.header('Cache-Control', cache);
    return reply.send(fs.createReadStream(store.coverOf(row.id)));
  };

  app.get('/opds/books/:id/file', async (req, reply) => {
    if (await basicAuth(req, reply)) return file(req, reply);
  });
  app.get('/opds/books/:id/cover', async (req, reply) => {
    if (await basicAuth(req, reply)) return cover(req, reply, 'private, max-age=86400');
  });

  const find = db.prepare(`SELECT t.user_id, t.last_used_at FROM opds_tokens t JOIN users u ON u.id = t.user_id
    WHERE t.token_hash = ? AND t.revoked_at IS NULL AND u.disabled = 0`);
  const touch = db.prepare('UPDATE opds_tokens SET last_used_at = ? WHERE user_id = ?');
  const tokenRoute = (handler: (req: FastifyRequest, reply: FastifyReply, href: ReturnType<typeof tokenLinks>) => unknown) =>
    async (req: FastifyRequest, reply: FastifyReply) => {
      reply.header('Cache-Control', 'no-store').header('Referrer-Policy', 'no-referrer');
      const { token } = req.query as { token?: unknown };
      const unauthorized = () => reply.code(401).send({ error: 'unauthorized', message: 'Link OPDS inválido ou revogado.' });
      if (typeof token !== 'string' || !/^opds_[A-Za-z0-9_-]{43}$/.test(token)) return unauthorized();
      const row = find.get(hashToken(token)) as { user_id: string; last_used_at: number | null } | undefined;
      if (!row) return unauthorized();
      const now = Date.now();
      if (row.last_used_at === null || now - row.last_used_at > 5 * 60_000) touch.run(now, row.user_id);
      return handler(req, reply, tokenLinks(token));
    };

  app.get('/v1/opds', tokenRoute((_req, reply, href) => xml(reply, rootFeed(Date.now(), href))));
  app.get('/v1/opds/opensearch.xml', tokenRoute((_req, reply, href) => xml(reply, openSearchXml(href), openSearchType)));
  const list = tokenRoute((req, reply, href) => {
    const parsed = tokenListQuery.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Busca inválida.' });
    const { q, offset, author, genre } = parsed.data;
    const { books, total } = store.list(q, PAGE, offset, undefined, { author, genre });
    return xml(reply, booksFeed(books, { q, offset, author, genre, limit: PAGE, total, now: Date.now() }, href));
  });
  app.get('/v1/opds/books', list);
  app.get('/v1/opds/search', list);
  for (const [path, field] of [['authors', 'author'], ['genres', 'genre']] as const) {
    app.get(`/v1/opds/${path}`, tokenRoute((req, reply, href) => {
      const parsed = listQuery.safeParse(req.query);
      if (!parsed.success) return reply.code(400).send({ error: 'invalid', message: 'Página inválida.' });
      const { offset } = parsed.data;
      const names = store.facets(field, PAGE + 1, offset).map(({ name }) => name);
      return xml(reply, facetsFeed(names, field, offset, PAGE, Date.now(), href));
    }));
  }
  app.get('/v1/opds/books/:id/file', tokenRoute(file));
  app.get('/v1/opds/books/:id/cover', tokenRoute((req, reply) => cover(req, reply, 'no-store')));

  const account = { preHandler: app.authenticate };
  app.get('/v1/opds/token', account, async (req, reply) => {
    const token = db.prepare(`SELECT created_at AS createdAt, last_used_at AS lastUsedAt FROM opds_tokens
      WHERE user_id = ? AND revoked_at IS NULL`).get(req.user.id) ?? null;
    return reply.header('Cache-Control', 'no-store').send({ token });
  });
  app.put('/v1/opds/token', account, async (req, reply) => {
    const token = `opds_${newToken()}`;
    const createdAt = Date.now();
    db.prepare(`INSERT INTO opds_tokens (user_id, token_hash, created_at) VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at,
        last_used_at = NULL, revoked_at = NULL`).run(req.user.id, hashToken(token), createdAt);
    return reply.header('Cache-Control', 'no-store').send({ token, createdAt });
  });
  app.delete('/v1/opds/token', account, async (req, reply) => {
    db.prepare('UPDATE opds_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(Date.now(), req.user.id);
    return reply.code(204).send();
  });
}
