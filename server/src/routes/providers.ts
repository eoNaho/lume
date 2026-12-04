import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { MIME, detectFormat, safeFilename, type BookFormat } from '../library/format.js';
import { imageMime } from '../library/store.js';
import { NetError, readLimited, safeFetch, type NetDeps } from '../providers/net.js';
import { mergeSearch } from '../providers/merge.js';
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
const importBody = z.object({ background: z.boolean().optional(), ref: z.string().min(1).max(6000), format: z.enum(['epub', 'pdf', 'cbz']).optional() });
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
  // Uma importação por pessoa de cada vez (cada uma ocupa banda e disco); as de segundo plano esperam numa fila.
  const importing = new Set<string>();
  const MAX_QUEUED = 20;
  const queues = new Map<string, { tail: Promise<void>; size: number }>();
  const enqueue = <T>(owner: string, task: () => Promise<T>): Promise<T> => {
    const queue = queues.get(owner) ?? { tail: Promise.resolve(), size: 0 };
    queues.set(owner, queue);
    queue.size++;
    const next = queue.tail.then(task).finally(() => {
      if (--queue.size === 0 && queues.get(owner) === queue) queues.delete(owner);
    });
    queue.tail = next.then(() => {}, () => {}); // a falha de um pedido já fica no status dele; não trava a fila
    return next;
  };

  type Imported = { book: ReturnType<typeof store.toPublic>; created: boolean };
  type ImportResult = Imported | { code: number; error: string; message: string };
  type ImportStatus =
    // `queued` é opcional: o app antigo só vê "resolving" enquanto espera a vez
    | { state: 'working'; stage: 'resolving' | 'downloading' | 'saving'; queued?: boolean }
    | ({ state: 'done' } & Imported)
    | { state: 'failed'; error: string; message: string };
  type ImportJob = { owner: string; request: string; status: ImportStatus; expiresAt: number };
  const jobs = new Map<string, ImportJob>();
  const running = new Set<Promise<void>>();
  let closing = false;
  app.addHook('preClose', async () => {
    closing = true;
    await Promise.allSettled(running);
  });

  app.get('/v1/providers/imports/:jobId', { preHandler: app.authenticate, config: { rateLimit: { max: 45, timeWindow: '1 minute' } } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    const job = jobs.get((req.params as { jobId: string }).jobId);
    if (!job || job.owner !== req.user.id || job.expiresAt <= Date.now()) {
      return reply.code(404).send({ error: 'not_found', message: 'A importação não está mais disponível. Tente novamente.' });
    }
    return job.status;
  });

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

  const importError = (e: unknown) => {
    if (e instanceof InvalidFile) return { code: 502, error: 'invalid_file', message: e.message };
    if (e instanceof NetError) {
      const code = e.code === 'too_big' ? 413 : e.code === 'no_file' ? 422 : e.code === 'rate' ? 429 : 502;
      const error = ['blocked', 'too_big', 'no_file', 'rate'].includes(e.code) ? e.code : 'provider';
      return { code, error, message: e.message };
    }
    return null;
  };

  const fail = (reply: FastifyReply, e: unknown) => {
    const info = importError(e);
    if (!info) throw e;
    return reply.code(info.code).send({ error: info.error, message: info.message });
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
    const items: (ReturnType<typeof publicItem> & { alsoIn: unknown[] })[] = [];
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
    // uma lista só, por relevância; a mesma obra em outras fontes vai em `alsoIn`
    for (const m of mergeSearch(q.data.q, successful)) {
      items.push({
        ...publicItem(m.provider, m.book),
        alsoIn: m.also.map((x) => ({
          providerId: x.provider.id,
          providerName: x.provider.name,
          ref: x.book.ref,
          formats: x.book.files.map((f) => ({ format: f.format, size: f.size ?? null })),
          canDownload: x.book.canDownload !== false,
        })),
      });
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
    const requested = body.data.format;
    const existing = (book: NonNullable<ReturnType<typeof store.bySource>>): ImportResult =>
      requested && requested !== book.format
        ? { code: 409, error: 'format_conflict', message: `O catálogo já tem este livro em ${book.format.toUpperCase()}. Baixe pelo catálogo ou escolha outra edição.` }
        : { book: store.toPublic(book, req.user.id), created: false };

    // o mesmo livro da mesma fonte já está no catálogo: devolve sem baixar de novo
    const known = store.bySource(p.id, body.data.ref);
    const send = (result: ReturnType<typeof existing>) =>
      'error' in result
        ? reply.code(result.code).send({ error: result.error, message: result.message })
        : reply.code(result.created ? 201 : 200).send(result);
    if (known) return send(existing(known));

    const request = JSON.stringify([p.id, body.data.ref, requested]);
    if (body.data.background) {
      for (const [jobId, job] of jobs) {
        if (job.owner === req.user.id && job.request === request && job.status.state === 'working') {
          return reply.code(202).send({ jobId });
        }
      }
    }

    const waiting = queues.get(req.user.id)?.size ?? 0;
    const limit = config.providers.hourlyLimit;
    if (limit > 0 && store.importsLastHour(req.user.id) + waiting >= limit) {
      return reply.code(429).send({ error: 'rate', message: `Limite de ${limit} livros por hora atingido. Tente mais tarde.` });
    }
    if (!body.data.background && (importing.has(req.user.id) || waiting > 0)) {
      return reply.code(429).send({ error: 'busy', message: 'Você já tem uma importação em andamento. Espere terminar.' });
    }
    if (waiting >= MAX_QUEUED) {
      return reply.code(429).send({ error: 'busy', message: `Você já tem ${MAX_QUEUED} livros na fila de importação. Espere alguns terminarem.` });
    }

    const run = async (stage: (stage: 'downloading' | 'saving') => void): Promise<ReturnType<typeof existing>> => {
      importing.add(req.user.id);
      let tmp = '';
      try {
        const book = await p.resolve(body.data.ref);
        const preferred = PREFERRED.map((format) => book.files.find((f) => f.format === format)).filter((f) => f !== undefined);
        const file = requested ? preferred.find((f) => f.format === requested) : preferred[0];
        if (requested && !file) throw new NetError('no_file', `O formato ${requested.toUpperCase()} não está disponível nesta edição.`);
        if (!file) throw new NetError('no_file', 'Esta fonte não tem um arquivo EPUB, PDF ou CBZ para este livro.');
        const max = config.providers.maxBytes;
        const alternative = p.fallbackFormats && !body.data.format ? preferred[1] : undefined;

        const id = newLibraryId();
        tmp = `${store.fileOf(id)}.${process.pid}.tmp`;
        stage('downloading');
        const download = () => p.download
          ? p.download(body.data.ref, file.format, tmp, max)
          : saveFile(p, file, tmp, max, netDeps);
        const { format, size, sha256 } = await download().catch((e) => {
          if (alternative && canUseAlternateFile(e)) return saveFile(p, alternative, tmp, max, netDeps);
          throw e;
        });
        if (requested && requested !== format) throw new InvalidFile('A fonte enviou um formato diferente do escolhido.');
        const same = store.bySha(sha256); // o mesmo arquivo veio por outro caminho
        if (same) return existing(same);

        stage('saving');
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
        if (concurrent) return existing(concurrent);

        const row = store.insert({
          id, title: book.title, author: book.author, description: book.description ?? '', language: book.language, genre: book.genre ?? '',
          format, filename: safeFilename(book.title, format), mime: MIME[format], size, sha256,
          source: p.id, source_ref: body.data.ref, added_by: req.user.id,
        }, tmp, cover);
        return { book: store.toPublic(row, req.user.id), created: true };
      } finally {
        importing.delete(req.user.id);
        if (tmp) fs.rmSync(tmp, { force: true });
      }
    };

    if (!body.data.background) {
      try { return send(await run(() => {})); } catch (e) { return fail(reply, e); }
    }

    if (closing) return reply.code(503).send({ error: 'busy', message: 'O servidor está reiniciando. Tente novamente.' });
    const now = Date.now();
    for (const [id, job] of jobs) if (job.expiresAt <= now) jobs.delete(id);
    if (jobs.size >= 256) {
      return reply.code(429).send({ error: 'busy', message: 'Há muitas importações no servidor. Tente novamente em instantes.' });
    }
    const jobId = randomUUID();
    const job: ImportJob = {
      owner: req.user.id, request, status: { state: 'working', stage: 'resolving', queued: waiting > 0 || importing.has(req.user.id) }, expiresAt: Infinity,
    };
    jobs.set(jobId, job);
    const task = enqueue(req.user.id, () => {
      if (closing) throw new NetError('network', 'O servidor reiniciou antes de chegar a vez deste livro. Tente novamente.');
      job.status = { state: 'working', stage: 'resolving' };
      return run((stage) => { job.status = { state: 'working', stage }; });
    })
      .then((result) => {
        job.status = 'error' in result
          ? { state: 'failed', error: result.error, message: result.message }
          : { state: 'done', ...result };
      })
      .catch((e: unknown) => {
        const info = importError(e);
        if (!info) req.log.error({ err: e }, 'Falha na importação de livro');
        job.status = { state: 'failed', error: info?.error ?? 'provider', message: info?.message ?? 'O servidor não conseguiu importar o livro.' };
      })
      .finally(() => {
        job.expiresAt = Date.now() + 10 * 60_000;
        running.delete(task);
      });
    running.add(task);
    return reply.code(202).send({ jobId });
  });
}
