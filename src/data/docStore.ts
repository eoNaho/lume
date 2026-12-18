import * as SQLite from 'expo-sqlite';
import type { Replaced } from './sync/conflicts';
import { WRITE_LOCAL_BATCH } from './docWrites';
import { retrySqliteLock } from './sqliteRetry';

/**
 * Armazenamento por documentos em cima do SQLite.
 *
 * Por que documentos e não uma tabela por entidade?
 *  - Um módulo novo declara `collections: ['minhaColecao']` e já pode gravar, sem migração.
 *  - Toda gravação marca o documento como "sujo" (dirty), e o motor de sincronização só
 *    precisa enviar os sujos. A mesma estrutura serve ao app local e à nuvem.
 *
 * Leitura é síncrona (cache em memória carregado no boot); escrita atualiza o cache na hora
 * e persiste em seguida, então a UI nunca espera o disco.
 */

export interface Doc {
  id: string;
}

export type LocalWrite = { collection: string; doc: Doc } | { collection: string; id: string };

export interface RemoteDoc {
  collection: string;
  id: string;
  /** JSON do documento já serializado. */
  json: string;
  updatedAt: number;
  deleted: boolean;
}

interface Row {
  collection: string;
  id: string;
  json: string;
  updated_at: number;
  deleted: number;
  dirty: number;
}

type Listener = () => void;

const SCHEMA = `
PRAGMA busy_timeout = 5000;
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS docs (
  collection TEXT NOT NULL,
  id         TEXT NOT NULL,
  json       TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  dirty      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection, id)
);
CREATE INDEX IF NOT EXISTS docs_dirty ON docs(dirty) WHERE dirty = 1;
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

const EMPTY: readonly never[] = Object.freeze([]) as readonly never[];

class DocStore {
  private db!: SQLite.SQLiteDatabase;
  private cache = new Map<string, Map<string, unknown>>();
  private snaps = new Map<string, readonly unknown[]>();
  private listeners = new Map<string, Set<Listener>>();
  private anyListeners = new Set<Listener>();
  private pendingDeletes = new Set<string>();

  isDeleting(collection: string, id: string) {
    return this.pendingDeletes.has(collection + '/' + id);
  }

  /** Última data conhecida de cada documento. Garante que uma edição local sempre seja mais nova que a já vista. */
  private stamps = new Map<string, number>();

  async init(collections: string[], isolated = false) {
    this.db = await retrySqliteLock(() => SQLite.openDatabaseAsync('lume.db', { useNewConnection: isolated }));
    await retrySqliteLock(() => this.db.execAsync(SCHEMA));
    for (const c of new Set(collections)) await this.load(c);
  }

  async close() {
    await this.db?.closeAsync();
  }

  private async load(collection: string) {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM docs WHERE collection = ? AND deleted = 0',
      [collection],
    );
    const map = new Map<string, unknown>();
    for (const r of rows) {
      map.set(r.id, JSON.parse(r.json));
      this.stamps.set(`${collection}/${r.id}`, r.updated_at);
    }
    this.cache.set(collection, map);
    this.snaps.delete(collection);
  }

  // ---------- leitura (síncrona, vinda do cache) ----------

  /** Lista estável: só muda de referência quando a coleção muda. Ideal para useSyncExternalStore. */
  snapshot<T extends Doc>(collection: string): readonly T[] {
    const cached = this.snaps.get(collection);
    if (cached) return cached as readonly T[];
    const map = this.cache.get(collection);
    if (!map) return EMPTY;
    const list = Array.from(map.values());
    this.snaps.set(collection, list);
    return list as readonly T[];
  }

  get<T extends Doc>(collection: string, id: string): T | undefined {
    return this.cache.get(collection)?.get(id) as T | undefined;
  }

  // ---------- escrita ----------

  /** Grava um documento. Fica "sujo" e será enviado na próxima sincronização. */
  async put<T extends Doc>(collection: string, doc: T) {
    const updatedAt = this.nextStamp(collection, doc.id);
    this.stamps.set(`${collection}/${doc.id}`, updatedAt);
    const dirty = 1;
    this.cacheSet(collection, doc);
    this.notify(collection);
    await this.db.runAsync(
      `INSERT INTO docs (collection, id, json, updated_at, deleted, dirty) VALUES (?, ?, ?, ?, 0, ?)
       ON CONFLICT(collection, id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at, deleted = 0, dirty = excluded.dirty`,
      [collection, doc.id, JSON.stringify(doc), updatedAt, dirty],
    );
  }

  /** Remove com "tombstone": a linha fica marcada como apagada para a exclusão chegar à nuvem. */
  async remove(collection: string, id: string) {
    this.cache.get(collection)?.delete(id);
    this.snaps.delete(collection);
    this.notify(collection);
    const stamp = this.nextStamp(collection, id);
    this.stamps.set(`${collection}/${id}`, stamp);
    await this.db.runAsync(
      `UPDATE docs SET deleted = 1, dirty = 1, updated_at = ? WHERE collection = ? AND id = ?`,
      [stamp, collection, id],
    );
  }

  /** Persiste o lote em um único comando SQLite e publica uma mudança por coleção. */
  async writeBatch(writes: readonly LocalWrite[]) {
    if (!writes.length) return;
    const byKey = new Map(writes.map((write) => {
      const id = 'doc' in write ? write.doc.id : write.id;
      return [`${write.collection}/${id}`, { write, id }] as const;
    }));
    const rows = [...byKey].map(([key, { write, id }]) => ({
      key, id, write, collection: write.collection, previous: this.stamps.get(key),
      updatedAt: this.nextStamp(write.collection, id), deleted: 'doc' in write ? 0 : 1,
      json: 'doc' in write ? JSON.stringify(write.doc) : '{}',
    }));
    // Reserva as versões antes do await para uma gravação concorrente sempre ganhar uma data maior.
    for (const row of rows) {
      this.stamps.set(row.key, row.updatedAt);
      if (row.deleted) this.pendingDeletes.add(row.key);
    }
    try {
      await this.db.runAsync(
        WRITE_LOCAL_BATCH,
        JSON.stringify(rows.map(({ id, collection, json, updatedAt, deleted }) => ({ id, collection, json, updatedAt, deleted }))),
      );
    } catch (error) {
      for (const row of rows) {
        if (this.stamps.get(row.key) !== row.updatedAt) continue;
        if (row.previous === undefined) this.stamps.delete(row.key);
        else this.stamps.set(row.key, row.previous);
      }
      throw error;
    } finally {
      for (const row of rows) if (row.deleted) this.pendingDeletes.delete(row.key);
    }
    const touched = new Set<string>();
    for (const { key, id, write, collection, updatedAt } of rows) {
      if (this.stamps.get(key) !== updatedAt) continue;
      if ('doc' in write) this.cacheSet(collection, write.doc);
      else {
        this.cache.get(collection)?.delete(id);
        this.snaps.delete(collection);
      }
      touched.add(collection);
    }
    for (const collection of touched) this.notify(collection);
  }

  // ---------- observação ----------

  subscribe(collection: string, fn: Listener) {
    let set = this.listeners.get(collection);
    if (!set) this.listeners.set(collection, (set = new Set()));
    set.add(fn);
    return () => set!.delete(fn);
  }

  /** Dispara em qualquer mudança de qualquer coleção. Usado pelo motor de sincronização. */
  onAnyChange(fn: Listener) {
    this.anyListeners.add(fn);
    return () => this.anyListeners.delete(fn);
  }

  // ---------- suporte à sincronização ----------

  async dirtyDocs(limit = 200): Promise<RemoteDoc[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM docs WHERE dirty = 1 ORDER BY updated_at ASC LIMIT ?',
      [limit],
    );
    return rows.map((r) => ({
      collection: r.collection,
      id: r.id,
      json: r.json,
      updatedAt: r.updated_at,
      deleted: r.deleted === 1,
    }));
  }

  /** Só limpa o "sujo" se o documento não mudou durante o envio. */
  async markClean(docs: RemoteDoc[]) {
    for (const d of docs) {
      await this.db.runAsync(
        'UPDATE docs SET dirty = 0 WHERE collection = ? AND id = ? AND updated_at = ?',
        [d.collection, d.id, d.updatedAt],
      );
    }
  }

  /** Aplica o que veio da nuvem. Vence a alteração mais recente (last-write-wins). */
  async applyRemote(docs: RemoteDoc[]): Promise<Replaced[]> {
    const touched = new Set<string>();
    const replaced: Replaced[] = [];
    for (const d of docs) {
      const key = `${d.collection}/${d.id}`;
      const local = await this.db.getFirstAsync<Row>(
        'SELECT updated_at, json, dirty, deleted FROM docs WHERE collection = ? AND id = ?',
        [d.collection, d.id],
      );
      if ((local && local.updated_at > d.updatedAt) || (this.stamps.get(key) ?? 0) > d.updatedAt) continue;
      const result = await this.db.runAsync(
        `INSERT INTO docs (collection, id, json, updated_at, deleted, dirty) VALUES (?, ?, ?, ?, ?, 0)
         ON CONFLICT(collection, id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at, deleted = excluded.deleted, dirty = 0
         WHERE docs.updated_at <= excluded.updated_at`,
        [d.collection, d.id, d.json, d.updatedAt, d.deleted ? 1 : 0],
      );
      if (!result.changes || (this.stamps.get(key) ?? 0) > d.updatedAt) continue;
      if (local && local.deleted === 0 && (local.json !== d.json || d.deleted)) {
        replaced.push({
          collection: d.collection,
          id: d.id,
          localJson: local.json,
          remoteJson: d.json,
          remoteDeleted: d.deleted,
          localDirty: local.dirty === 1,
        });
      }
      this.stamps.set(key, d.updatedAt);
      if (this.cache.has(d.collection)) {
        if (d.deleted) {
          this.cache.get(d.collection)!.delete(d.id);
          this.snaps.delete(d.collection);
        } else this.cacheSet(d.collection, JSON.parse(d.json) as Doc);
        touched.add(d.collection);
      }
    }
    touched.forEach((c) => this.notify(c));
    return replaced;
  }

  // ---------- meta (chave/valor, não sincroniza) ----------

  async getMeta(key: string): Promise<string | null> {
    const r = await this.db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
    return r?.value ?? null;
  }

  async setMeta(key: string, value: string) {
    await this.db.runAsync(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }

  async setMetaIfUnchanged(key: string, previous: string, value: string) {
    const result = await this.db.runAsync('UPDATE meta SET value = ? WHERE key = ? AND value = ?', [value, key, previous]);
    return result.changes > 0;
  }

  // ---------- internos ----------

  /** Agora, ou 1 ms depois da última versão conhecida, o que for maior (protege contra relógio atrasado). */
  private nextStamp(collection: string, id: string) {
    return Math.max(Date.now(), (this.stamps.get(`${collection}/${id}`) ?? 0) + 1);
  }

  private cacheSet(collection: string, doc: Doc) {
    let map = this.cache.get(collection);
    if (!map) this.cache.set(collection, (map = new Map()));
    map.set(doc.id, doc);
    this.snaps.delete(collection);
  }

  private notify(collection: string) {
    this.listeners.get(collection)?.forEach((fn) => fn());
    this.anyListeners.forEach((fn) => fn());
  }
}

export const docStore = new DocStore();

/** Carrega coleções num contexto sem interface, sem substituir o cache do app. */
export async function withLocalDocuments<T>(collections: string[], read: (store: DocStore) => Promise<T>): Promise<T> {
  const store = new DocStore();
  try {
    await store.init(collections, true);
    return await read(store);
  } finally {
    await store.close();
  }
}
