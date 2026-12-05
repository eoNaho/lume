import type { LibraryBook, ProviderItem } from '@/data/server/library';

export interface SeriesEdition<T> {
  key: string;
  label: string;
  item: T;
}

export interface SeriesEntry<T> {
  kind: 'series';
  id: string;
  title: string;
  author: string;
  cover?: string | null;
  format?: string;
  providerId?: string;
  providerName?: string;
  editions: SeriesEdition<T>[];
}

export interface SingleEntry<T> {
  kind: 'single';
  id: string;
  item: T;
}

export type GroupedRow<T> = SeriesEntry<T> | SingleEntry<T>;

export interface GroupedResult<T> {
  rows: GroupedRow<T>[];
  totalItems: number;
  seriesCount: number;
}

const HQNOW_REF = /^(\d{1,10}):(\d{1,10})$/;
const MANGADEX_REF = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\|([a-z]{2}(?:-[a-z]{2})?)\|/i;
const DASH_EDITION = /^(.+?)\s*(?:—|–)\s*(.+)$/;
const HASH_EDITION = /^(.+?)\s+(#\d+(?:[.,]\d+)?(?:\s*[-–]\s*#?\d+(?:[.,]\d+)?)?(?:\s*[:·-]\s*.+)?)$/;
const CHAPTER_PREFIX = /^cap[íi]tulo\s+(\d+(?:[.,]\d+)?)(?:\s*[:·-]\s*(.+))?$/i;

function normalizeKey(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Formata o rótulo da edição de forma compacta ("Capítulo 1" → "#1", "Capítulo 2: Nome" → "#2 · Nome"). */
export function formatEditionLabel(raw: string): string {
  const clean = raw.trim();
  const chapter = CHAPTER_PREFIX.exec(clean);
  if (chapter) {
    return chapter[2]?.trim() ? `#${chapter[1]} · ${chapter[2].trim()}` : `#${chapter[1]}`;
  }
  return clean;
}

/** Extrai série e rótulo da edição a partir do título (e do ref estruturado de HQ Now / MangaDex). */
export function splitSeriesTitle(title: string, providerId?: string, ref?: string): {
  seriesKey: string;
  seriesTitle: string;
  editionLabel: string;
} | null {
  const trimmed = title.trim();
  const dash = DASH_EDITION.exec(trimmed);
  const hash = !dash ? HASH_EDITION.exec(trimmed) : null;

  if (providerId === 'hqnow' && ref) {
    const m = HQNOW_REF.exec(ref);
    if (m) {
      const seriesTitle = dash ? dash[1].trim() : hash ? hash[1].trim() : trimmed;
      const editionLabel = dash ? formatEditionLabel(dash[2]) : hash ? hash[2].trim() : '#1';
      return { seriesKey: `hqnow:${m[1]}`, seriesTitle, editionLabel };
    }
  }

  if (providerId === 'mangadex' && ref) {
    const m = MANGADEX_REF.exec(ref);
    if (m) {
      const seriesTitle = dash ? dash[1].trim() : trimmed;
      const editionLabel = dash ? formatEditionLabel(dash[2]) : 'Vol. 1';
      return { seriesKey: `mangadex:${m[1].toLowerCase()}:${m[2].toLowerCase()}`, seriesTitle, editionLabel };
    }
  }

  if (dash && /^(?:vol\.?|cap\.?|cap[íi]tulo|ed\.?|#|parte|tomo|livro|book|issue|anual)/i.test(dash[2].trim())) {
    const seriesTitle = dash[1].trim();
    return {
      seriesKey: `${providerId ?? 'catalog'}:${normalizeKey(seriesTitle)}`,
      seriesTitle,
      editionLabel: formatEditionLabel(dash[2]),
    };
  }

  if (hash) {
    const seriesTitle = hash[1].trim();
    return {
      seriesKey: `${providerId ?? 'catalog'}:${normalizeKey(seriesTitle)}`,
      seriesTitle,
      editionLabel: hash[2].trim(),
    };
  }

  return null;
}

function groupGeneric<T>(
  items: readonly T[],
  info: (item: T) => {
    id: string;
    title: string;
    author: string;
    cover?: string | null;
    format?: string;
    providerId?: string;
    providerName?: string;
    ref?: string;
  },
): GroupedResult<T> {
  const buckets = new Map<string, {
    meta: ReturnType<typeof info>;
    seriesTitle: string;
    editions: SeriesEdition<T>[];
  }>();
  const order: Array<{ kind: 'bucket'; key: string } | { kind: 'single'; id: string; item: T }> = [];

  for (const item of items) {
    const meta = info(item);
    const parsed = splitSeriesTitle(meta.title, meta.providerId, meta.ref);
    if (!parsed) {
      order.push({ kind: 'single', id: meta.id, item });
      continue;
    }
    let bucket = buckets.get(parsed.seriesKey);
    if (!bucket) {
      bucket = { meta, seriesTitle: parsed.seriesTitle, editions: [] };
      buckets.set(parsed.seriesKey, bucket);
      order.push({ kind: 'bucket', key: parsed.seriesKey });
    }
    bucket.editions.push({ key: meta.id, label: parsed.editionLabel, item });
  }

  const rows: GroupedRow<T>[] = [];
  let seriesCount = 0;

  for (const slot of order) {
    if (slot.kind === 'single') {
      rows.push({ kind: 'single', id: slot.id, item: slot.item });
      continue;
    }
    const bucket = buckets.get(slot.key)!;
    if (bucket.editions.length >= 2) {
      seriesCount += 1;
      rows.push({
        kind: 'series',
        id: slot.key,
        title: bucket.seriesTitle,
        author: bucket.meta.author,
        cover: bucket.meta.cover,
        format: bucket.meta.format,
        providerId: bucket.meta.providerId,
        providerName: bucket.meta.providerName,
        editions: bucket.editions,
      });
    } else {
      const only = bucket.editions[0];
      rows.push({ kind: 'single', id: only.key, item: only.item });
    }
  }

  return { rows, totalItems: items.length, seriesCount };
}

/** Agrupa resultados das fontes por série (HQ Now, MangaDex e séries numeradas), preservando ordem. */
export function groupProviderItems(items: readonly ProviderItem[], fallbackProvider?: string | null): GroupedResult<ProviderItem> {
  return groupGeneric(items, (item) => {
    const providerId = item.providerId ?? fallbackProvider ?? undefined;
    return {
      id: `${providerId ?? ''}:${item.ref}`,
      title: item.title,
      author: item.author,
      cover: item.cover,
      format: item.formats[0]?.format,
      providerId,
      providerName: item.providerName,
      ref: item.ref,
    };
  });
}

/** Agrupa livros do catálogo compartilhado que pertençam à mesma série numerada. */
export function groupCatalogBooks(books: readonly LibraryBook[]): GroupedResult<LibraryBook> {
  return groupGeneric(books, (book) => ({
    id: book.id,
    title: book.title,
    author: book.author,
    cover: book.hasCover ? book.id : null,
    format: book.format,
    providerId: 'catalog',
  }));
}
