import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { MIME, detectFormat, safeFilename, type BookFormat } from '../library/format.js';
import { imageMime } from '../library/store.js';
import { NetError, readLimited, safeFetch, type NetDeps } from '../providers/net.js';
import type { Provider, ProviderBook, ProviderFile, SearchFilters } from '../providers/types.js';
import { newLibraryId } from './library.js';

const searchQuery = z.object({
  q: z.string().trim().max(200).default(''),
  page: z.coerce.number().int().min(1).max(50).default(1),
  language: z.enum(['pt', 'en', 'es', 'fr', 'de', 'it']).optional(),
  format: z.enum(['epub', 'pdf', 'cbz']).optional(),
  fromYear: z.coerce.number().int().min(1000).max(2100).optional(),
  toYear: z.coerce.number().int().min(1000).max(2100).optional(),
}).refine((value) => !value.fromYear || !value.toYear || value.fromYear <= value.toYear, {
  message: 'O ano inicial deve ser menor ou igual ao ano final.',
});
const importBody = z.object({ ref: z.string().min(1).max(6000), format: z.enum(['epub', 'pdf', 'cbz']).optional() });
const PREFERRED: BookFormat[] = ['epub', 'pdf', 'cbz'];
const MAX_COVER = 400 * 1024;

class InvalidFile extends Error {}

const sizeError = () => new NetError('too_big', 'O arquivo é maior que o limite de importação deste servidor.');

async function saveFile(p: Provider, file: ProviderFile, tmp: string, max: number, netDeps: NetDeps) {
  if (!file.url) throw new InvalidFile('A fonte não forneceu o endereço do arquivo.');
  if (file.size && file.size > max) throw sizeError();
  const { res } = await safeFetch(file.url, { hosts: p.hosts, allowPrivate: p.allowPrivate, timeoutMs: 180_000 }, netDeps);
  if (Number(res.headers.get('content-length')) > max) {
    await res.body?.cancel().catch(() => {});
    throw sizeError();
  }

  const hash = createHash('sha256');
  let size = 0;
  const meter = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > max) return cb(sizeError());
      hash.update(chunk);
      cb(null, chunk);
    },
  });
  if (!res.body) throw new InvalidFile('A fonte não enviou o arquivo.');
  await pipeline(Readable.fromWeb(res.body as never), meter, fs.createWriteStream(tmp));

  const fd = fs.openSync(tmp, 'r');
  try {
    const head = Buffer.alloc(1024);
    const n = fs.readSync(fd, head, 0, head.length, 0);
    const format = detectFormat(head.subarray(0, n), file.format);
    if (!format) throw new InvalidFile('A fonte não entregou um livro válido (EPUB, PDF ou CBZ).');
    return { format, size, sha256: hash.digest('hex') };
  } finally {
    fs.closeSync(fd);
  }
}

function canUseAlternateFile(error: unknown): boolean {
  return error instanceof InvalidFile || error instanceof NetError && (
    error.code === 'too_big' || error.code === 'http' && (error.httpStatus === 404 || error.httpStatus === 410)
  );
}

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
      canDownload: b.canDownload !== false,
      providerId: p.id,
      providerName: p.name,
      libraryId: inLib?.id ?? null,
    };
  };

  const fail = (reply: FastifyReply, e: unknown) => {
    if (e instanceof InvalidFile) return reply.code(502).send({ error: 'invalid_file', message: e.message });
    if (e instanceof NetError) {
      const code = e.code === 'too_big' ? 413 : e.code === 'no_file' ? 422 : e.code === 'rate' ? 429 : 502;
      const error = ['blocked', 'too_big', 'no_file', 'rate'].includes(e.code) ? e.code : 'provider';
      return reply.code(code).send({ error, message: e.message });
    }
    throw e;
  };

  app.get('/v1/providers', { preHandler: app.authenticate }, async (req) => ({
    providers: [...providers.values()].map((p) => ({ id: p.id, name: p.name, description: p.description, kind: p.kind })),
    canImport: canImport(req.user),
    importPolicy: config.providers.importPolicy,
  }));

  app.get('/v1/providers/search', { preHandler: app.authenticate, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const q = searchQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Busca ou filtros inválidos.' });
    const filters: SearchFilters = {
      language: q.data.language,
      format: q.data.format,
      fromYear: q.data.fromYear,
      toYear: q.data.toYear,
    };
    const results = await Promise.all([...providers.values()].map(async (p) => {
      try {
        const result = await p.search(q.data.q, q.data.page, filters);
        return { provider: p, result };
      } catch (error) {
        return { provider: p, error };
      }
    }));
    const items: ReturnType<typeof publicItem>[] = [];
    const errors: { providerId: string; providerName: string; message: string }[] = [];
    const successful: { provider: Provider; items: ProviderBook[] }[] = [];
    let hasMore = false;
    for (const item of results) {
      if ('error' in item) {
        errors.push({ providerId: item.provider.id, providerName: item.provider.name, message: item.error instanceof Error ? item.error.message : 'Falha ao buscar nesta fonte.' });
      } else {
        successful.push({ provider: item.provider, items: item.result.items });
        hasMore ||= item.result.hasMore;
      }
    }
    const longestPage = Math.max(0, ...successful.map((source) => source.items.length));
    for (let index = 0; index < longestPage; index++) {
      for (const source of successful) {
        const book = source.items[index];
        if (book) items.push(publicItem(source.provider, book));
      }
    }
    return { items, hasMore: q.data.page < 50 && hasMore, page: q.data.page, errors };
  });

  app.get('/v1/providers/:id/search', { preHandler: app.authenticate, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const p = find((req.params as { id: string }).id);
    if (!p) return reply.code(404).send({ error: 'not_found', message: 'Fonte não encontrada ou desligada.' });
    const q = searchQuery.safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'invalid', message: 'Busca inválida.' });
    try {
      const filters: SearchFilters = {
        language: q.data.language,
        format: q.data.format,
        fromYear: q.data.fromYear,
        toYear: q.data.toYear,
      };
      const r = await p.search(q.data.q, q.data.page, filters);
      return { items: r.items.map((b) => publicItem(p, b)), hasMore: q.data.page < 50 && r.hasMore, page: q.data.page, errors: [] };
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
      const preferred = PREFERRED.map((format) => book.files.find((f) => f.format === format)).filter((f) => f !== undefined);
      const file = preferred.find((f) => f.format === body.data.format) ?? preferred[0];
      if (!file) return reply.code(422).send({ error: 'no_file', message: 'Esta fonte não tem um arquivo EPUB, PDF ou CBZ para este livro.' });
      const max = config.providers.maxBytes;
      const alternative = p.fallbackFormats && !body.data.format ? preferred[1] : undefined;

      const id = newLibraryId();
      tmp = `${store.fileOf(id)}.${process.pid}.tmp`;
      const download = () => p.download
        ? p.download(body.data.ref, file.format, tmp, max)
        : saveFile(p, file, tmp, max, netDeps);
      const { format, size, sha256 } = await download().catch((e) => {
        if (alternative && canUseAlternateFile(e)) return saveFile(p, alternative, tmp, max, netDeps);
        throw e;
      });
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
    } catch (e) {
      return fail(reply, e);
    } finally {
      importing.delete(req.user.id);
      if (tmp) fs.rmSync(tmp, { force: true });
    }
  });
}
