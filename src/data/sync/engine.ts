import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import { config } from '@/config';
import { purgeSampleData } from '@/domain/actions';
import { docStore } from '../docStore';
import { detectConflicts, docKey, type SyncConflict } from './conflicts';
import type { SyncAdapter, SyncStatus } from './types';

const CURSOR_KEY = 'sync.cursor';
const BATCH = 200;

interface Snapshot {
  status: SyncStatus;
  lastSyncAt: number | null;
  error: string | null;
  /** Versões minhas que a nuvem substituiu por outras mais novas, ainda não resolvidas (as mais novas primeiro). */
  conflicts: SyncConflict[];
}

const MAX_CONFLICTS = 20;

class SyncEngine {
  private adapter: SyncAdapter | null = null;
  private snap: Snapshot = { status: 'disabled', lastSyncAt: null, error: null, conflicts: [] };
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
      const pushedKeys = new Set<string>();
      for (;;) {
        const dirty = await docStore.dirtyDocs(BATCH);
        if (dirty.length === 0) break;
        await adapter.push(dirty);
        for (const d of dirty) pushedKeys.add(docKey(d.collection, d.id));
        await docStore.markClean(dirty);
        if (dirty.length < BATCH) break;
      }
      // 2) traz o que mudou lá
      let cursor = await docStore.getMeta(CURSOR_KEY);
      for (;;) {
        const res = await adapter.pull(cursor);
        if (res.docs.length) {
          const replaced = await docStore.applyRemote(res.docs);
          await purgeSampleData();
          this.addConflicts(detectConflicts(replaced, pushedKeys, Date.now()));
        }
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

  private addConflicts(found: SyncConflict[]) {
    if (found.length === 0) return;
    const keys = new Set(found.map((c) => c.key));
    this.set({ conflicts: [...found, ...this.snap.conflicts.filter((c) => !keys.has(c.key))].slice(0, MAX_CONFLICTS) });
  }

  /**
   * Resolve um conflito. `keepMine`: grava de novo a versão que ficou para trás, que agora é a mais nova
   * e vai para os outros aparelhos. Senão, só aceita a versão que veio da nuvem.
   */
  async resolveConflict(key: string, keepMine: boolean) {
    const c = this.snap.conflicts.find((x) => x.key === key);
    this.set({ conflicts: this.snap.conflicts.filter((x) => x.key !== key) });
    if (c && keepMine) await docStore.put(c.collection, JSON.parse(c.localJson));
  }

  dismissConflicts() {
    this.set({ conflicts: [] });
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
