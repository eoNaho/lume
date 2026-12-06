import fs from 'node:fs';
import path from 'node:path';
import rateLimit from '@fastify/rate-limit';
import Fastify, { LogController, type FastifyInstance, type FastifyRequest } from 'fastify';
import { scheduleBackups } from './backup.js';
import { loadConfig, type Config } from './config.js';
import { openDb, type DB } from './db.js';
import { createLibraryStore } from './library/store.js';
import authPlugin from './plugins/auth.js';
import { createProviders } from './providers/index.js';
import type { NetDeps } from './providers/net.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import fileRoutes from './routes/files.js';
import convertRoutes from './routes/convert.js';
import diagnosticsRoutes from './routes/diagnostics.js';
import kosyncRoutes from './routes/kosync.js';
import libraryRoutes from './routes/library.js';
import opdsRoutes from './routes/opds.js';
import providerRoutes from './routes/providers.js';
import statsRoutes from './routes/stats.js';
import syncRoutes from './routes/sync.js';
import speechRoutes from './routes/speech.js';

export interface BuiltApp {
  app: FastifyInstance;
  db: DB;
  config: Config;
}

export async function buildApp(overrides: Partial<Config> = {}, opts: { logger?: boolean; net?: NetDeps } = {}): Promise<BuiltApp> {
  const config = loadConfig(process.env, overrides);
  fs.mkdirSync(config.dataDir, { recursive: true });
  const db = openDb(path.join(config.dataDir, 'lume.db'));

  const app = Fastify({
    logger: opts.logger === false ? false : { level: config.logLevel },
    // Fastify registra a URL bruta, inclusive em 404. Suprime o log de URLs com credenciais.
    logController: new class extends LogController {
      isLogDisabled(request: FastifyRequest) {
        const query = request.url.indexOf('?');
        return query >= 0 && new URLSearchParams(request.url.slice(query + 1)).has('token');
      }
    }(),
    // Atrás do Tailscale Serve/Funnel ou de um proxy, o IP real vem no cabeçalho.
    trustProxy: true,
    bodyLimit: 1024 * 1024,
  });

  app.decorate('db', db);
  app.decorate('config', config);
  // `net` existe para os testes trocarem a internet por respostas falsas
  app.decorate('netDeps', opts.net ?? {});
  app.decorate('providers', createProviders(config.providers, opts.net ?? {}));
  app.decorate('library', createLibraryStore(db, config));

  await app.register(rateLimit, { global: false });
  await app.register(authPlugin);

  app.get('/health', async () => ({ ok: true }));

  /** O app consulta isto ao digitar a URL do servidor: confirma que é um servidor Lume e diz como cadastrar. */
  app.get('/v1/info', async () => {
    const users = (db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n;
    return {
      name: 'lume-server',
      version: '0.1.0',
      registration: users === 0 ? 'open' : config.registration,
      needsFirstUser: users === 0,
      maxUploadBytes: config.maxUploadBytes,
      quotaBytes: config.quotaBytes,
      library: true,
    };
  });

  await app.register(authRoutes);
  await app.register(syncRoutes);
  await app.register(speechRoutes);
  await app.register(fileRoutes);
  await app.register(libraryRoutes);
  await app.register(diagnosticsRoutes);
  await app.register(convertRoutes);
  await app.register(kosyncRoutes);
  if (config.opdsServer) await app.register(opdsRoutes);
  await app.register(providerRoutes);
  await app.register(statsRoutes);
  await app.register(adminRoutes);

  const stopBackups = scheduleBackups(db, config, { info: (m) => app.log.info(m), error: (e) => app.log.error(e) });
  app.addHook('onClose', async () => {
    stopBackups();
    db.close();
  });

  return { app, db, config };
}
