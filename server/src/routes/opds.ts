import fs from 'node:fs';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { booksFeed, openSearchXml, rootFeed } from '../library/opdsFeed.js';
import { DUMMY_HASH, verifyPassword } from '../security.js';
import { sendFile } from './stream.js';

const OPDS_TYPE = 'application/atom+xml;charset=utf-8';
const safeLibId = (s: string) => /^lb_[a-f0-9]{16}$/.test(s);
const listQuery = z.object({
  q: z.string().max(200).default(''),
  offset: z.coerce.number().int().min(0).default(0),
});
const PAGE = 30;

/** Tentativas erradas por IP: depois de 10 em um minuto, o IP espera. Leitores de OPDS repetem pedidos sem parar. */
const WINDOW_MS = 60_000;
const MAX_FAILS = 10;

/**
 * Catálogo OPDS (leitores como KOReader e Moon+ Reader). Os leitores só sabem usar login e senha (HTTP Basic),
 * então esta é a única parte do servidor que aceita a senha em cada pedido. Por isso fica desligada por padrão
 * (`LUME_OPDS_SERVER=true`) e só deve ser exposta por HTTPS (Tailscale Serve, por exemplo).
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

  app.get('/opds', async (req, reply) => {
    if (!(await basicAuth(req, reply))) return;
    return xml(reply, rootFeed(Date.now()));
  });

  app.get('/opds/opensearch.xml', async (req, reply) => {
    if (!(await basicAuth(req, reply))) return;
    return xml(reply, openSearchXml(), 'application/opensearchdescription+xml;charset=utf-8');
  });

  app.get('/opds/books', async (req, reply) => {
    if (!(await basicAuth(req, reply))) return;
    const q = listQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Busca inválida.' });
    const { books, total } = store.list(q.data.q, PAGE, q.data.offset);
    return xml(reply, booksFeed(books, { q: q.data.q, offset: q.data.offset, limit: PAGE, total, now: Date.now() }));
  });

  app.get('/opds/books/:id/file', async (req, reply) => {
    if (!(await basicAuth(req, reply))) return;
    const { id } = req.params as { id: string };
    const row = safeLibId(id) ? store.get(id) : undefined;
    const file = row ? store.fileOf(row.id) : '';
    if (!row || !fs.existsSync(file)) return reply.code(404).send({ error: 'not_found', message: 'Arquivo não encontrado no catálogo.' });
    return sendFile(req, reply, { file, size: row.size, mime: row.mime, sha256: row.sha256, filename: row.filename });
  });

  app.get('/opds/books/:id/cover', async (req, reply) => {
    if (!(await basicAuth(req, reply))) return;
    const { id } = req.params as { id: string };
    const row = safeLibId(id) ? store.get(id) : undefined;
    if (!row || !row.has_cover || !fs.existsSync(store.coverOf(row.id))) return reply.code(404).send({ error: 'not_found', message: 'Sem capa.' });
    reply.header('Content-Type', row.cover_mime);
    reply.header('Cache-Control', 'private, max-age=86400');
    return reply.send(fs.createReadStream(store.coverOf(row.id)));
  });
}
