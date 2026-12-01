/**
 * Cache LRU em memória com orçamento em bytes (Spec v1.0, seção 10).
 * Padrão inicial: 24 MB para snapshots decodificados.
 * Separado do cache de metadados e de imagens remotas.
 */
export const DEFAULT_MEMORY_CACHE_BYTES = 24 * 1024 * 1024;
export const DEFAULT_DISK_CACHE_BYTES = 100 * 1024 * 1024;

interface CacheEntry<T> {
  value: T;
  bytes: number;
  bookId?: string;
}

export interface CacheStats {
  entries: number;
  bytesUsed: number;
  maxBytes: number;
  hits: number;
  misses: number;
  evictions: number;
}

export class LruAssetCache<T = unknown> {
  private readonly map = new Map<string, CacheEntry<T>>();
  private bytesUsed = 0;
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  constructor(
    public readonly maxBytes: number = DEFAULT_MEMORY_CACHE_BYTES,
    private readonly onEvict?: (key: string, value: T) => void,
  ) {}

  get(key: string): T | undefined {
    const entry = this.map.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    this.hits += 1;
    // Atualiza ordem LRU movendo para o final do Map
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, bytes: number, bookId?: string): void {
    const safeBytes = Math.max(0, Math.round(bytes));
    if (safeBytes > this.maxBytes) {
      // Item maior que o orçamento inteiro: não guarda para evitar evicção total
      return;
    }
    const existing = this.map.get(key);
    if (existing) {
      this.bytesUsed -= existing.bytes;
      this.map.delete(key);
    }
    this.map.set(key, { value, bytes: safeBytes, bookId });
    this.bytesUsed += safeBytes;

    while (this.bytesUsed > this.maxBytes && this.map.size > 0) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.map.get(oldestKey)!;
      this.map.delete(oldestKey);
      this.bytesUsed -= oldest.bytes;
      this.evictions += 1;
      this.onEvict?.(oldestKey, oldest.value);
    }
  }

  invalidateBook(bookId: string): number {
    let removed = 0;
    for (const [key, entry] of Array.from(this.map.entries())) {
      if (entry.bookId === bookId || key.includes(`|${bookId}|`)) {
        this.map.delete(key);
        this.bytesUsed -= entry.bytes;
        this.onEvict?.(key, entry.value);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    for (const [key, entry] of this.map.entries()) {
      this.onEvict?.(key, entry.value);
    }
    this.map.clear();
    this.bytesUsed = 0;
  }

  stats(): CacheStats {
    return {
      entries: this.map.size,
      bytesUsed: this.bytesUsed,
      maxBytes: this.maxBytes,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
    };
  }
}

/** Instância compartilhada para cache de paletas extraídas e snapshots estáticos opcionais. */
export const paletteCache = new LruAssetCache<{ dominant: string; accent: string }>(2 * 1024 * 1024);
export const snapshotCache = new LruAssetCache<unknown>(DEFAULT_MEMORY_CACHE_BYTES);
