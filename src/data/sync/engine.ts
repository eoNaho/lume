import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import { config } from '@/config';
import { docStore } from '../docStore';
import type { SyncAdapter, SyncStatus } from './types';

const CURSOR_KEY = 'sync.cursor';
const BATCH = 200;

interface Snapshot {
  status: SyncStatus;
  lastSyncAt: number | null;
  error: string | null;
}

class SyncEngine {
  private adapter: SyncAdapter | null = null;
  private snap: Snapshot = { status: 'disabled', lastSyncAt: null, error: null };
  private listeners = new Set<() => void>();
  private running = false;
  private again = false;
  private debounce: ReturnType<typeof setTimeout> | null = null;
  private started = false;

  getSnapshot = () => this.snap;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  setAdapter(adapter: SyncAdapter | null) {
    this.adapter = adapter;
    this.set({ status: adapter ? 'idle' : 'disabled', error: null });
    if (adapter) void this.sync();
  }

  /** Liga os gatilhos: mudança local (com atraso), app voltando ao primeiro plano e relógio. */
  start() {
    if (this.started) return;
    this.started = true;
    docStore.onAnyChange(() => {
      if (!this.adapter) return;
      if (this.debounce) clearTimeout(this.debounce);
      this.debounce = setTimeout(() => void this.sync(), 2500);
    });
    AppState.addEventListener('change', (s) => {
      if (s === 'active') void this.sync();
    });
    setInterval(() => void this.sync(), config.syncIntervalMs);
  }

  async sync() {
    const adapter = this.adapter;
    if (!adapter) return;
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    this.set({ status: 'syncing', error: null });
    try {
      if (!(await adapter.isReady())) {
        this.set({ status: 'disabled' });
        return;
      }
      // 1) envia o que mudou aqui
      for (;;) {
        const dirty = await docStore.dirtyDocs(BATCH);
        if (dirty.length === 0) break;
        await adapter.push(dirty);
        await docStore.markClean(dirty);
        if (dirty.length < BATCH) break;
      }
      // 2) traz o que mudou lá
      let cursor = await docStore.getMeta(CURSOR_KEY);
      for (;;) {
        const res = await adapter.pull(cursor);
        if (res.docs.length) await docStore.applyRemote(res.docs);
        cursor = res.cursor ?? cursor;
        if (cursor) await docStore.setMeta(CURSOR_KEY, cursor);
        if (!res.hasMore) break;
      }
      this.set({ status: 'idle', lastSyncAt: Date.now() });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const offline = /network|failed to fetch|timeout|offline/i.test(msg);
      this.set({ status: offline ? 'offline' : 'error', error: offline ? null : msg });
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        void this.sync();
      }
    }
  }

  private set(patch: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((fn) => fn());
  }
}

export const syncEngine = new SyncEngine();

export function useSyncState(): Snapshot {
  return useSyncExternalStore(syncEngine.subscribe, syncEngine.getSnapshot, syncEngine.getSnapshot);
}
