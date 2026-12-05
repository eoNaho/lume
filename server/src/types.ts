import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from './config.js';
import type { DB } from './db.js';
import type { LibraryStore } from './library/store.js';
import type { NetDeps } from './providers/net.js';
import type { Provider } from './providers/types.js';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  share: boolean;
  isAdmin: boolean;
  sessionId: string;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  share: boolean;
  isAdmin: boolean;
  totpEnabled?: boolean;
}

declare module 'fastify' {
  interface FastifyInstance {
    db: DB;
    config: Config;
    /** Catálogo compartilhado de livros do servidor. */
    library: LibraryStore;
    /** Fontes de livros ligadas (Gutenberg, Open Library, OPDS cadastrados). */
    providers: Map<string, Provider>;
    netDeps: NetDeps;
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireAdmin: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    user: AuthUser;
  }
}

export const toPublic = (u: AuthUser | (PublicUser & { sessionId?: string })): PublicUser => ({
  id: u.id,
  username: u.username,
  displayName: u.displayName,
  avatarColor: u.avatarColor,
  share: u.share,
  isAdmin: u.isAdmin,
  totpEnabled: 'totpEnabled' in u ? u.totpEnabled : undefined,
});

/** YYYY-MM-DD do dia local do cliente. */
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

export function dayDiff(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
}

export const utcToday = () => new Date().toISOString().slice(0, 10);
