import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { MIME, detectFormat, safeFilename, type BookFormat } from '../library/format.js';
import { imageMime } from '../library/store.js';
import { NetError, readLimited, safeFetch } from '../providers/net.js';
import type { Provider, ProviderBook } from '../providers/types.js';
import { newLibraryId } from './library.js';

const searchQuery = z.object({ q: z.string().trim().max(200).default(''), page: z.coerce.number().int().min(1).max(50).default(1) });
const importBody = z.object({ ref: z.string().min(1).max(6000), format: z.enum(['epub', 'pdf', 'cbz']).optional() });
const PREFERRED: BookFormat[] = ['epub', 'pdf', 'cbz'];
const MAX_COVER = 400 * 1024;

/**
 * Fontes de livros (providers) permitidas: o servidor busca e baixa para o catálogo compartilhado, e o app
 * baixa do catálogo. O app nunca fala direto com a fonte (nem para as capas).
 */
export default async function providerRoutes(app: FastifyInstance) {
  const { config, library: store, providers, netDeps } = app;
  const importing = new Set<string>(); // uma importação por pessoa de cada vez: cada uma ocupa banda e disco

  const canImport = (u: { isAdmin: boolean }) => config.providers.importPolicy === 'users' || u.isAdmin;
  const find = (id: string) => providers.get(id);

  const coverPath = (p: Provider, url: string) => `/v1/providers/${p.id}/cover?u=${encodeURIComponent(url)}`;
  const publicItem = (p: Provider, b: ProviderBook) => {
    const inLib = store.bySource(p.id, b.ref);
    return {
      ref: b.ref, title: b.title, author: b.author, language: b.language, year: b.year ?? null, genre: b.genre ?? '',
      description: b.description ?? '', cover: b.cover ? coverPath(p, b.cover) : null,
      formats: b.files.map((f) => ({ format: f.format, size: f.size ?? null })),
      libraryId: inLib?.id ?? null,
    };
  };

  const fail = (reply: any, e: unknown) => {
    if (e instanceof NetError) {
      const code = e.code === 'too_big' ? 413 : 502;
      return reply.code(code).send({ error: e.code === 'blocked' ? 'blocked' : e.code === 'too_big' ? 'too_big' : 'provider', message: e.message });
    }
    throw e;
  };

  app.get('/v1/providers', { preHandler: app.authenticate }, async (req) => ({
    providers: [...providers.values()].map((p) => ({ id: p.id, name: p.name, description: p.description, kind: p.kind })),
    canImport: canImport(req.user),
    importPolicy: config.providers.importPolicy,
  }));

  app.get('/v1/providers/:id/search', { preHandler: app.authenticate, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const p = find((req.params as { id: string }).id);
    if (!p) return reply.code(404).send({ error: 'not_found', message: 'Fonte não encontrada ou desligada.' });
    const q = searchQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Busca inválida.' });
    try {
      const r = await p.search(q.data.q, q.data.page);
      return { items: r.items.map((b) => publicItem(p, b)), hasMore: q.data.page < 50 && r.hasMore, page: q.data.page };
    } catch (e) {
      return fail(reply, e);
    }
  });

  // capa de uma fonte, repassada pelo servidor (só dos hosts da própria fonte)
  app.get('/v1/providers/:id/cover', { preHandler: app.authenticate, config: { rateLimit: { max: 240, timeWindow: '1 minute' } } }, async (req, reply) => {
    const p = find((req.params as { id: string }).id);
    const u = (req.query as { u?: string }).u;
    if (!p || !u) return reply.code(404).send({ error: 'not_found', message: 'Capa não encontrada.' });
    try {
      const { res } = await safeFetch(u, { hosts: p.hosts, allowPrivate: p.allowPrivate, timeoutMs: 15_000 }, netDeps);
      const bytes = await readLimited(res, MAX_COVER);
      const mime = imageMime(bytes);
      if (!mime) return reply.code(502).send({ error: 'provider', message: 'A fonte não entregou uma imagem.' });
      reply.header('Content-Type', mime);
      reply.header('Cache-Control', 'private, max-age=86400');
      return reply.send(bytes);
    } catch (e) {
      return fail(reply, e);
    }
  });

  app.post('/v1/providers/:id/import', { preHandler: app.authenticate, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const p = find((req.params as { id: string }).id);
    if (!p) return reply.code(404).send({ error: 'not_found', message: 'Fonte não encontrada ou desligada.' });
    if (!canImport(req.user)) {
      return reply.code(403).send({ error: 'forbidden', message: 'Neste servidor só administradores trazem livros das fontes. Peça ao admin.' });
    }
    const body = importBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'invalid', message: 'Pedido inválido.' });

    // o mesmo livro da mesma fonte já está no catálogo: devolve sem baixar de novo
    const known = store.bySource(p.id, body.data.ref);
    if (known) return reply.send({ book: store.toPublic(known, req.user.id), created: false });

    const limit = config.providers.hourlyLimit;
    if (limit > 0 && store.importsLastHour(req.user.id) >= limit) {
      return reply.code(429).send({ error: 'rate', message: `Limite de ${limit} livros por hora atingido. Tente mais tarde.` });
    }
    if (importing.has(req.user.id)) return reply.code(429).send({ error: 'busy', message: 'Você já tem uma importação em andamento. Espere terminar.' });

    importing.add(req.user.id);
    let tmp = '';
    try {
      const book = await p.resolve(body.data.ref);
      const file = (body.data.format && book.files.find((f) => f.format === body.data.format)) || PREFERRED.map((fm) => book.files.find((f) => f.format === fm)).find(Boolean);
      if (!file) return reply.code(422).send({ error: 'no_file', message: 'Esta fonte não tem um arquivo EPUB, PDF ou CBZ para este livro.' });
      const max = config.providers.maxBytes;
      if (file.size && file.size > max) return reply.code(413).send({ error: 'too_big', message: 'O arquivo é maior que o limite de importação deste servidor.' });

      const id = newLibraryId();
      tmp = `${store.fileOf(id)}.${process.pid}.tmp`;
      const { res } = await safeFetch(file.url, { hosts: p.hosts, allowPrivate: p.allowPrivate, timeoutMs: 180_000 }, netDeps);
      const declared = Number(res.headers.get('content-length'));
      if (Number.isFinite(declared) && declared > max) {
        res.body?.cancel().catch(() => {});
        return reply.code(413).send({ error: 'too_big', message: 'O arquivo é maior que o limite de importação deste servidor.' });
      }

      const hash = createHash('sha256');
      let size = 0;
      const meter = new Transform({
        transform(chunk, _enc, cb) {
          size += chunk.length;
          if (size > max) return cb(Object.assign(new Error('too_big'), { code: 'too_big' }));
          hash.update(chunk);
          cb(null, chunk);
        },
      });
      if (!res.body) throw new NetError('network', 'A fonte não enviou o arquivo.');
      await pipeline(Readable.fromWeb(res.body as never), meter, fs.createWriteStream(tmp));

      const fd = fs.openSync(tmp, 'r');
      const head = Buffer.alloc(1024);
      const n = fs.readSync(fd, head, 0, head.length, 0);
      fs.closeSync(fd);
      const format = detectFormat(head.subarray(0, n), file.format);
      if (!format) {
        return reply.code(502).send({ error: 'invalid_file', message: 'A fonte não entregou um livro válido (EPUB, PDF ou CBZ).' });
      }

      const sha256 = hash.digest('hex');
      const same = store.bySha(sha256); // o mesmo arquivo veio por outro caminho
      if (same) return reply.send({ book: store.toPublic(same, req.user.id), created: false });

      // capa: se falhar, o livro entra sem capa
      let cover: { bytes: Buffer; mime: string } | null = null;
      if (book.cover) {
        try {
          const { res: c } = await safeFetch(book.cover, { hosts: p.hosts, allowPrivate: p.allowPrivate, timeoutMs: 15_000 }, netDeps);
          const bytes = await readLimited(c, MAX_COVER);
          const mime = imageMime(bytes);
          if (mime) cover = { bytes, mime };
        } catch {
          /* sem capa */
        }
      }

      // Outra conta pode ter finalizado o mesmo livro enquanto a capa era baixada.
      const concurrent = store.bySource(p.id, body.data.ref) ?? store.bySha(sha256);
      if (concurrent) return reply.send({ book: store.toPublic(concurrent, req.user.id), created: false });

      const row = store.insert({
        id, title: book.title, author: book.author, description: book.description ?? '', language: book.language, genre: book.genre ?? '',
        format, filename: safeFilename(book.title, format), mime: MIME[format], size, sha256,
        source: p.id, source_ref: body.data.ref, added_by: req.user.id,
      }, tmp, cover);
      return reply.code(201).send({ book: store.toPublic(row, req.user.id), created: true });
    } catch (e: any) {
      if (e?.code === 'too_big') return reply.code(413).send({ error: 'too_big', message: 'O arquivo é maior que o limite de importação deste servidor.' });
      return fail(reply, e);
    } finally {
      importing.delete(req.user.id);
      if (tmp) fs.rmSync(tmp, { force: true });
    }
  });
}
