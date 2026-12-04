import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import multipart from '@fastify/multipart';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { sendFile } from './stream.js';

const ALLOWED: Record<string, string> = {
  '.epub': 'application/epub+zip',
  '.pdf': 'application/pdf',
  '.cbz': 'application/vnd.comicbook+zip',
  '.cbr': 'application/vnd.comicbook-rar',
  '.cbt': 'application/x-cbt',
  '.txt': 'text/plain; charset=utf-8',
  // audiolivros (um arquivo por livro; o tamanho máximo segue LUME_MAX_UPLOAD_MB)
  '.m4b': 'audio/mp4',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
};

const safeId = (s: string) => /^[a-zA-Z0-9_.-]{1,120}$/.test(s) && !s.includes('..');

export default async function fileRoutes(app: FastifyInstance) {
  const { db, config } = app;
  const root = path.join(config.dataDir, 'files');
  fs.mkdirSync(root, { recursive: true });

  await app.register(multipart, { limits: { fileSize: config.maxUploadBytes, files: 1 } });

  const usedBytes = (userId: string) =>
    (db.prepare('SELECT COALESCE(SUM(size), 0) AS n FROM files WHERE user_id = ?').get(userId) as { n: number }).n;

  const fileOf = (userId: string, bookId: string) => path.join(root, userId, bookId);

  // ---------- upload ----------
  const upload = async (req: FastifyRequest, reply: FastifyReply) => {
    const { bookId } = req.params as { bookId: string };
    if (!safeId(bookId)) return reply.code(400).send({ error: 'invalid', message: 'Id de livro inválido.' });

    const part = await req.file();
    if (!part) return reply.code(400).send({ error: 'invalid', message: 'Envie o arquivo no campo "file".' });

    // o nome original pode vir em ?name= (clientes que enviam o arquivo com outro nome local)
    const originalName = path.basename(String((req.query as { name?: string }).name || part.filename));
    const ext = path.extname(originalName).toLowerCase();
    const mime = ALLOWED[ext];
    if (!mime) return reply.code(415).send({ error: 'format', message: 'Formato não suportado. Use EPUB, PDF, CBZ ou CBR.' });

    const dir = path.join(root, req.user.id);
    fs.mkdirSync(dir, { recursive: true });
    const finalPath = fileOf(req.user.id, bookId);
    const tmpPath = `${finalPath}.${process.pid}.tmp`;

    const hash = createHash('sha256');
    let size = 0;
    const meter = new Transform({
      transform(chunk, _enc, cb) {
        size += chunk.length;
        hash.update(chunk);
        cb(null, chunk);
      },
    });

    try {
      await pipeline(part.file, meter, fs.createWriteStream(tmpPath));
      if (part.file.truncated) throw Object.assign(new Error('too_big'), { code: 'too_big' });

      const previous = (db.prepare('SELECT size FROM files WHERE user_id = ? AND book_id = ?').get(req.user.id, bookId) as { size: number } | undefined)?.size ?? 0;
      if (config.quotaBytes > 0 && usedBytes(req.user.id) - previous + size > config.quotaBytes) {
        throw Object.assign(new Error('quota'), { code: 'quota' });
      }

      fs.renameSync(tmpPath, finalPath);
    } catch (err: unknown) {
      fs.rmSync(tmpPath, { force: true });
      const code = err instanceof Error && 'code' in err ? (err as { code?: unknown }).code : undefined;
      if (code === 'too_big' || code === 'FST_REQ_FILE_TOO_LARGE')
        return reply.code(413).send({ error: 'too_big', message: 'Arquivo maior que o limite do servidor.' });
      if (code === 'quota') return reply.code(413).send({ error: 'quota', message: 'Sua cota de armazenamento acabou.' });
      throw err;
    }

    const sha256 = hash.digest('hex');
    db.prepare(
      `INSERT INTO files (user_id, book_id, filename, mime, size, sha256, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, book_id) DO UPDATE SET filename = excluded.filename, mime = excluded.mime, size = excluded.size, sha256 = excluded.sha256, uploaded_at = excluded.uploaded_at`,
    ).run(req.user.id, bookId, originalName, mime, size, sha256, Date.now());

    return reply.code(201).send({ bookId, filename: originalName, size, sha256, mime });
  };
  // PUT é o verbo natural; POST existe porque algumas bibliotecas de upload de celular só fazem POST.
  app.put('/v1/files/:bookId', { preHandler: app.authenticate }, upload);
  app.post('/v1/files/:bookId', { preHandler: app.authenticate }, upload);

  // ---------- lista ----------
  app.get('/v1/files', { preHandler: app.authenticate }, async (req) => {
    const rows = db
      .prepare('SELECT book_id, filename, mime, size, sha256, uploaded_at FROM files WHERE user_id = ? ORDER BY uploaded_at DESC')
      .all(req.user.id) as { book_id: string; filename: string; mime: string; size: number; sha256: string; uploaded_at: number }[];
    return {
      files: rows.map((r) => ({ bookId: r.book_id, filename: r.filename, mime: r.mime, size: r.size, sha256: r.sha256, uploadedAt: r.uploaded_at })),
      usedBytes: usedBytes(req.user.id),
      quotaBytes: config.quotaBytes,
    };
  });

  // ---------- download (com Range, para retomar e para ler PDFs grandes sem baixar tudo) ----------
  app.get('/v1/files/:bookId', { preHandler: app.authenticate }, async (req, reply) => {
    const { bookId } = req.params as { bookId: string };
    if (!safeId(bookId)) return reply.code(400).send({ error: 'invalid', message: 'Id de livro inválido.' });
    const row = db.prepare('SELECT filename, mime, size, sha256 FROM files WHERE user_id = ? AND book_id = ?').get(req.user.id, bookId) as
      | { filename: string; mime: string; size: number; sha256: string }
      | undefined;
    const file = fileOf(req.user.id, bookId);
    if (!row || !fs.existsSync(file)) return reply.code(404).send({ error: 'not_found', message: 'Arquivo não encontrado no servidor.' });

    return sendFile(req, reply, { file, size: row.size, mime: row.mime, sha256: row.sha256, filename: row.filename });
  });

  // ---------- remover ----------
  app.delete('/v1/files/:bookId', { preHandler: app.authenticate }, async (req, reply) => {
    const { bookId } = req.params as { bookId: string };
    if (!safeId(bookId)) return reply.code(400).send({ error: 'invalid', message: 'Id de livro inválido.' });
    db.prepare('DELETE FROM files WHERE user_id = ? AND book_id = ?').run(req.user.id, bookId);
    fs.rmSync(fileOf(req.user.id, bookId), { force: true });
    return { ok: true };
  });
}
