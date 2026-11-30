import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { MIME, detectFormat } from '../library/format.js';
import { imageMime } from '../library/store.js';
import { sendFile } from './stream.js';

export const newLibraryId = () => `lb_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
const safeLibId = (s: string) => /^lb_[a-f0-9]{16}$/.test(s);

const publishBody = z.object({
  bookId: z.string().regex(/^[a-zA-Z0-9_.-]{1,120}$/),
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(200).default(''),
  description: z.string().max(2000).default(''),
  genre: z.string().trim().max(60).default(''),
  language: z.string().trim().max(20).default(''),
  /** Capa pequena em data URI (a mesma que o app guarda no livro). */
  thumb: z.string().max(220_000).optional(),
});

const listQuery = z.object({
  q: z.string().max(200).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0),
});

/** Decodifica a capa enviada pelo app. Devolve null se não for uma imagem pequena de verdade. */
export function decodeThumb(dataUri: string | undefined): { bytes: Buffer; mime: string } | null {
  const m = /^data:image\/[a-z+]+;base64,([A-Za-z0-9+/=]+)$/.exec(dataUri ?? '');
  if (!m) return null;
  const bytes = Buffer.from(m[1], 'base64');
  const mime = imageMime(bytes);
  return bytes.length > 0 && bytes.length <= 150 * 1024 && mime ? { bytes, mime } : null;
}

/** Catálogo compartilhado: os mesmos livros para todas as contas do servidor. */
export default async function libraryRoutes(app: FastifyInstance) {
  const { db, config, library: store } = app;

  app.get('/v1/library', { preHandler: app.authenticate }, async (req, reply) => {
    const q = listQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Busca inválida.' });
    return store.list(q.data.q, q.data.limit, q.data.offset);
  });

  app.get('/v1/library/:id', { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = safeLibId(id) ? store.get(id) : undefined;
    if (!row) return reply.code(404).send({ error: 'not_found', message: 'Livro não encontrado no catálogo.' });
    return { book: store.toPublic(row) };
  });

  app.get('/v1/library/:id/file', { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = safeLibId(id) ? store.get(id) : undefined;
    const file = row ? store.fileOf(row.id) : '';
    if (!row || !fs.existsSync(file)) return reply.code(404).send({ error: 'not_found', message: 'Arquivo não encontrado no catálogo.' });
    return sendFile(req, reply, { file, size: row.size, mime: row.mime, sha256: row.sha256, filename: row.filename });
  });

  app.get('/v1/library/:id/cover', { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = safeLibId(id) ? store.get(id) : undefined;
    if (!row || !row.has_cover || !fs.existsSync(store.coverOf(row.id))) return reply.code(404).send({ error: 'not_found', message: 'Sem capa.' });
    reply.header('Content-Type', row.cover_mime);
    reply.header('Cache-Control', 'private, max-age=86400');
    return reply.send(fs.createReadStream(store.coverOf(row.id)));
  });

  // ---------- publicar um livro que a pessoa já enviou ao servidor ----------
  app.post('/v1/library/publish', { preHandler: app.authenticate }, async (req, reply) => {
    const body = publishBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid', message: 'Dados inválidos. Informe ao menos o título.' });
    const b = body.data;

    const mine = db.prepare('SELECT filename, size, sha256 FROM files WHERE user_id = ? AND book_id = ?').get(req.user.id, b.bookId) as
      | { filename: string; size: number; sha256: string }
      | undefined;
    const src = path.join(config.dataDir, 'files', req.user.id, b.bookId);
    if (!mine || !fs.existsSync(src)) {
      return reply.code(404).send({ error: 'not_found', message: 'Envie o arquivo do livro ao servidor antes de publicar no catálogo.' });
    }

    const dup = store.bySha(mine.sha256);
    if (dup) return reply.send({ book: store.toPublic(dup), created: false });

    const fd = fs.openSync(src, 'r');
    const head = Buffer.alloc(1024);
    const n = fs.readSync(fd, head, 0, head.length, 0);
    fs.closeSync(fd);
    const ext = path.extname(mine.filename).toLowerCase();
    const format = detectFormat(head.subarray(0, n), ext === '.cbz' || ext === '.cbr' ? 'cbz' : undefined);
    if (!format) return reply.code(415).send({ error: 'format', message: 'O arquivo não parece ser um EPUB, PDF ou CBZ.' });

    const id = newLibraryId();
    const tmp = `${store.fileOf(id)}.${process.pid}.tmp`;
    fs.copyFileSync(src, tmp);
    fs.renameSync(tmp, store.fileOf(id));

    const cover = decodeThumb(b.thumb);
    if (cover) fs.writeFileSync(store.coverOf(id), cover.bytes);

    const row = store.insert({
      id, title: b.title, author: b.author, description: b.description, language: b.language, genre: b.genre,
      format, filename: mine.filename, mime: MIME[format], size: mine.size, sha256: mine.sha256,
      has_cover: cover ? 1 : 0, cover_mime: cover?.mime ?? '', source: 'upload', source_ref: null, added_by: req.user.id,
    });
    return reply.code(201).send({ book: store.toPublic(row), created: true });
  });

  // ---------- remover (admin, ou quem publicou) ----------
  app.delete('/v1/library/:id', { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = safeLibId(id) ? store.get(id) : undefined;
    if (!row) return reply.code(404).send({ error: 'not_found', message: 'Livro não encontrado no catálogo.' });
    if (!req.user.isAdmin && row.added_by !== req.user.id) {
      return reply.code(403).send({ error: 'forbidden', message: 'Só o admin ou quem publicou pode remover este livro do catálogo.' });
    }
    store.remove(row.id);
    return { ok: true };
  });
}
