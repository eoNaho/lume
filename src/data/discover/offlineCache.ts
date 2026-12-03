import type { RecommendedBook } from './types';

const KEY = 'discover.feed.v1';
type Entries = Record<string, { at: number; items: RecommendedBook[] }>;
interface Store {
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;
}

/** Cache local limitado, sem dados privados do catálogo do servidor. */
export function createOfflineFeedCache(store: Store, ttl: number, now = Date.now) {
  let pending = Promise.resolve();
  const load = async (): Promise<Entries> => {
    try {
      const value: unknown = JSON.parse((await store.getMeta(KEY)) ?? '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value as Entries : {};
    } catch { return {}; }
  };
  return {
    async readLatest(): Promise<RecommendedBook[]> {
      const entries = Object.values(await load()).filter((entry) => entry && Array.isArray(entry.items));
      entries.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
      return (entries[0]?.items ?? []).filter((item) => item && typeof item.title === 'string' && typeof item.author === 'string');
    },
    async read(key: string, freshOnly = false): Promise<RecommendedBook[]> {
      const entry = (await load())[key];
      if (!entry || (freshOnly && (!Number.isFinite(entry.at) || now() - entry.at >= ttl))) return [];
      return Array.isArray(entry.items) ? entry.items.filter((item) => item && typeof item.title === 'string' && typeof item.author === 'string') : [];
    },
    write(key: string, items: RecommendedBook[]) {
      const task = pending.then(async () => {
        const safe = items.filter((item) => item.source === 'openlibrary').map(({ coverHeaders, ...item }) => item);
        if (!safe.length) return;
        const entries = Object.entries(await load()).filter(([existing]) => existing !== key).slice(-11);
        await store.setMeta(KEY, JSON.stringify(Object.fromEntries([...entries, [key, { at: now(), items: safe }]])));
      });
      pending = task.catch(() => {});
      return pending;
    },
  };
}
