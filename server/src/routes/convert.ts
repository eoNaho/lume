import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multipart from '@fastify/multipart';
import type { FastifyInstance } from 'fastify';
import { CbrError, cbrToCbz } from '../library/cbr.js';
import { is7z, cb7ToCbz } from '../library/seven.js';
import { MobiError, looksLikeMobi, mobiToEpub } from '../library/mobi.js';
import { sendFile } from './stream.js';

/** Quanto tempo o CBZ convertido fica esperando o app baixar. */
const KEEP_MS = 15 * 60_000;

interface Job {
  owner: string;
  file: string;
  size: number;
  expiresAt: number;
  mime: string;
  filename: string;
}

/**
 * Converte CBR (RAR, inclusive RAR5) em CBZ para o app, que não descompacta RAR. Em duas etapas, porque o
 * upload nativo do app só devolve texto: `POST /v1/convert/cbz` recebe o CBR e devolve um id;
 * `GET /v1/convert/:id` entrega o CBZ (só para quem enviou). Nada fica guardado: o CBZ some em 15 minutos.
 */
export default async function convertRoutes(app: FastifyInstance) {
  const { config } = app;
  const dir = path.join(config.dataDir, 'tmp', 'convert');
  fs.mkdirSync(dir, { recursive: true });
  const jobs = new Map<string, Job>();
  const busy = new Set<string>();

  const sweep = () => {
    const now = Date.now();
    for (const [id, job] of jobs) {
      if (job.expiresAt > now) continue;
      jobs.delete(id);
      fs.rmSync(job.file, { force: true });
    }
  };
  // sobras de uma execução anterior (o servidor reiniciou no meio)
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { force: true });
  const timer = setInterval(sweep, 60_000);
  timer.unref();
  app.addHook('onClose', async () => {
    clearInterval(timer);
    for (const job of jobs.values()) fs.rmSync(job.file, { force: true });
  });

  await app.register(multipart, { limits: { fileSize: config.maxUploadBytes, files: 1 } });

  app.post('/v1/convert/cbz', { preHandler: app.authenticate, config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req, reply) => {
    // converter ocupa a CPU: uma conversão por pessoa de cada vez
    if (busy.has(req.user.id)) return reply.code(429).send({ error: 'busy', message: 'Já há uma conversão sua em andamento. Espere terminar.' });
    const part = await req.file();
    if (!part) return reply.code(400).send({ error: 'invalid', message: 'Envie o arquivo no campo "file".' });
    busy.add(req.user.id);
    try {
      const data = new Uint8Array(await part.toBuffer());
      if (part.file.truncated) return reply.code(413).send({ error: 'too_big', message: 'Arquivo maior que o limite do servidor.' });
      const { zip, files } = is7z(data) ? await cb7ToCbz(data) : await cbrToCbz(data);
      sweep();
      const id = randomUUID();
      const file = path.join(dir, `${id}.cbz`);
      fs.writeFileSync(file, zip);
      jobs.set(id, {
        owner: req.user.id, file, size: zip.length, expiresAt: Date.now() + KEEP_MS,
        mime: 'application/vnd.comicbook+zip', filename: 'convertido.cbz',
      });
      return reply.code(201).send({ id, files, size: zip.length });
    } catch (e) {
      if (e instanceof CbrError) return reply.code(e.code === 'too_big' ? 413 : 422).send({ error: e.code, message: e.message });
      if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ error: 'too_big', message: 'Arquivo maior que o limite do servidor.' });
      throw e;
    } finally {
      busy.delete(req.user.id);
    }
  });

  app.post('/v1/convert/epub', { preHandler: app.authenticate, config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req, reply) => {
    if (busy.has(req.user.id)) return reply.code(429).send({ error: 'busy', message: 'Já há uma conversão sua em andamento. Espere terminar.' });
    const part = await req.file();
    if (!part) return reply.code(400).send({ error: 'invalid', message: 'Envie o arquivo no campo "file".' });
    busy.add(req.user.id);
    try {
      const data = new Uint8Array(await part.toBuffer());
      if (part.file.truncated) return reply.code(413).send({ error: 'too_big', message: 'Arquivo maior que o limite do servidor.' });
      if (!looksLikeMobi(data.subarray(0, 78))) return reply.code(422).send({ error: 'not_mobi', message: 'O arquivo não é MOBI/AZW.' });
      const epub = mobiToEpub(data);
      sweep();
      const id = randomUUID();
      const file = path.join(dir, `${id}.epub`);
      fs.writeFileSync(file, epub);
      jobs.set(id, {
        owner: req.user.id, file, size: epub.length, expiresAt: Date.now() + KEEP_MS,
        mime: 'application/epub+zip', filename: 'convertido.epub',
      });
      return reply.code(201).send({ id, size: epub.length });
    } catch (e) {
      if (e instanceof MobiError) return reply.code(422).send({ error: e.code, message: e.message });
      throw e;
    } finally {
      busy.delete(req.user.id);
    }
  });

  app.get('/v1/convert/:id', { preHandler: app.authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    sweep();
    const job = jobs.get(id);
    if (!job || job.owner !== req.user.id || !fs.existsSync(job.file)) {
      return reply.code(404).send({ error: 'not_found', message: 'Conversão não encontrada ou expirada. Converta de novo.' });
    }
    return sendFile(req, reply, { file: job.file, size: job.size, mime: job.mime, sha256: id, filename: job.filename });
  });
}
