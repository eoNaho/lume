import type { BookFormat } from '@/domain/types';
import type { LibraryBook, ProviderItem } from '@/data/server/library';
import { foldText } from './profile';
import type { RecommendedBook } from './types';

export interface DownloadOption {
  kind: 'catalog' | 'provider';
  id: string;
  title: string;
  author: string;
  format?: BookFormat;
  sizeBytes?: number | null;
  language?: string;
  sourceName: string;
  catalogEntry?: LibraryBook;
  providerId?: string;
  providerItem?: ProviderItem;
  score: number;
}

const FORMAT_RANK: Record<BookFormat, number> = {
  epub: 4,
  pdf: 3,
  cbz: 2,
  txt: 1,
  audio: 0, // o catálogo do servidor não traz audiolivro; nunca é a melhor escolha para baixar texto
};

/**
 * Monta uma busca enxuta e eficaz para o catálogo/fontes do servidor:
 * remove subtítulos após `:` ou `(` e inclui o sobrenome do autor quando o título é muito curto.
 */
export function buildServerSearchQuery(book: Pick<RecommendedBook, 'title' | 'author'>): string {
  const cleanTitle = book.title
    .split(/[:(\[]/)[0]
    .replace(/\s+/g, ' ')
    .trim();
  const baseTitle = cleanTitle.length >= 2 ? cleanTitle : book.title.trim();
  const authorParts = book.author
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 1);
  const surname = authorParts.at(-1);
  if (baseTitle.length <= 12 && surname && foldText(surname) !== 'desconhecido') {
    return `${baseTitle} ${surname}`.slice(0, 120);
  }
  return baseTitle.slice(0, 120);
}

function similarityScore(
  rec: Pick<RecommendedBook, 'title' | 'author'>,
  candTitle: string,
  candAuthor: string,
): number {
  const rt = foldText(rec.title.split(/[:(\[]/)[0] || rec.title);
  const ct = foldText(candTitle.split(/[:(\[]/)[0] || candTitle);
  if (!rt || !ct) return 0;

  let score = 0;
  if (ct === rt) score += 6;
  else if (ct.includes(rt) || rt.includes(ct)) score += 3.5;
  else {
    // Sobreposição de palavras relevantes (>= 3 letras)
    const rWords = rt.split(' ').filter((w) => w.length >= 3);
    const cSet = new Set(ct.split(' '));
    const hits = rWords.filter((w) => cSet.has(w)).length;
    if (rWords.length > 0 && hits / rWords.length >= 0.6) {
      score += 2.2 * (hits / rWords.length);
    } else {
      return 0;
    }
  }

  const ra = foldText(rec.author);
  const ca = foldText(candAuthor);
  if (ra && ca) {
    const surname = ra.split(' ').at(-1) ?? '';
    if (ca === ra) score += 3;
    else if (surname.length >= 3 && ca.includes(surname)) score += 2;
  }

  return score;
}

export function formatFileSize(bytes?: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Encontra correspondências exatas ou próximas já disponíveis no catálogo do servidor. */
export function matchCatalogBooks(
  rec: Pick<RecommendedBook, 'title' | 'author'>,
  entries: readonly LibraryBook[],
): DownloadOption[] {
  const matches: DownloadOption[] = [];
  for (const entry of entries) {
    const sim = similarityScore(rec, entry.title, entry.author);
    if (sim < 3) continue;
    const fmtBoost = FORMAT_RANK[entry.format] ?? 0;
    const langBoost = /^pt/i.test(entry.language) ? 1.2 : 0;
    matches.push({
      kind: 'catalog',
      id: `cat:${entry.id}`,
      title: entry.title,
      author: entry.author,
      format: entry.format,
      sizeBytes: entry.size,
      language: entry.language,
      sourceName: 'Catálogo do servidor',
      catalogEntry: entry,
      score: sim + fmtBoost * 0.4 + langBoost,
    });
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 3);
}

/** Encontra edições baixáveis nas fontes habilitadas do servidor (Z-Library, Gutenberg, OPDS...). */
export function matchProviderDownloads(
  rec: Pick<RecommendedBook, 'title' | 'author'>,
  items: readonly ProviderItem[],
  providerNameById?: ReadonlyMap<string, string>,
): DownloadOption[] {
  const matches: DownloadOption[] = [];
  for (const item of items) {
    if (item.canDownload === false && !item.libraryId) continue;
    const sim = similarityScore(rec, item.title, item.author);
    if (sim < 2.8) continue;

    // Escolhe o melhor formato disponível (epub > pdf > cbz > txt)
    const sortedFormats = [...(item.formats ?? [])].sort(
      (a, b) => (FORMAT_RANK[b.format] ?? 0) - (FORMAT_RANK[a.format] ?? 0),
    );
    const bestFmt = sortedFormats[0];
    const fmtBoost = bestFmt ? (FORMAT_RANK[bestFmt.format] ?? 0) : 0;
    const langBoost = /^pt/i.test(item.language) ? 1.5 : 0;
    const providerId = item.providerId;
    const sourceName =
      item.providerName ??
      (providerId ? providerNameById?.get(providerId) : undefined) ??
      'Fonte do servidor';

    matches.push({
      kind: 'provider',
      id: `prov:${providerId ?? 'src'}:${item.ref}`,
      title: item.title,
      author: item.author,
      format: bestFmt?.format,
      sizeBytes: bestFmt?.size,
      language: item.language,
      sourceName,
      providerId,
      providerItem: item,
      score: sim + fmtBoost * 0.45 + langBoost + (item.libraryId ? 1.5 : 0),
    });
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 3);
}
