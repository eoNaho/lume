import { api, ApiError } from '../server/api';
import { isLoggedIn, useServer } from '../server/session';
import type { RemoteDoc, SyncAdapter } from './types';

const BATCH = 200;

interface PullResponse {
  docs: RemoteDoc[];
  cursor: string | null;
  hasMore: boolean;
}

/** Adapter do servidor próprio (veja server/). Cada pessoa só enxerga os próprios documentos. */
export const serverAdapter: SyncAdapter = {
  id: 'lume-server',

  async isReady() {
    const s = useServer.getState();
    return !!s.url && isLoggedIn();
  },

  async push(docs) {
    for (let i = 0; i < docs.length; i += BATCH) {
      await api('/v1/sync/push', { method: 'POST', body: { docs: docs.slice(i, i + BATCH) }, timeoutMs: 30_000 });
    }
  },

  async pull(cursor) {
    return api<PullResponse>('/v1/sync/pull', { query: { cursor: cursor ?? undefined }, timeoutMs: 30_000 });
  },
};

export { ApiError };
