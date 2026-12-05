import type { Book } from '@/domain/types';
import { mix } from '@/theme/packs';

/** Lógica da tela de download do servidor, sem React Native para poder testar em Node. */

export type RowState =
  /** Já está neste aparelho: abre a tela do livro. */
  | { kind: 'open' }
  /** Pronto para baixar. */
  | { kind: 'download' }
  /** Em andamento. `pct` (0 a 100) quando o aparelho já está recebendo o arquivo; `label` diz a etapa. */
  | { kind: 'busy'; pct: number | null; label: string };

/**
 * @param local o livro que este aparelho já tem para este item (se tem)
 * @param hasFile o arquivo dele está mesmo aqui (pode ter chegado só o registro, por sincronização)
 * @param progress andamento do download para o aparelho, de 0 a 1, se estiver baixando
 * @param step etapa de uma operação mais longa ("O servidor está baixando…"), se estiver em curso
 */
export function rowState(local: Book | undefined, hasFile: boolean, progress: number | undefined, step: string | undefined): RowState {
  if (progress !== undefined) return { kind: 'busy', pct: Math.round(progress * 100), label: 'Baixando para o aparelho' };
  if (step) return { kind: 'busy', pct: null, label: step };
  if (local && hasFile) return { kind: 'open' };
  return { kind: 'download' };
}

export const mb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Tem arquivo no catálogo ou a fonte oferece download público. */
export function canOfferDownload(item: { canDownload?: boolean; libraryId?: string | null }) {
  return !!item.libraryId || item.canDownload !== false;
}

/** Junta a próxima página de resultados à lista, sem repetir o que já está (a fonte pode mudar de ordem entre as páginas). */
export function mergePage<T>(prev: readonly T[], next: readonly T[], key: (t: T) => string): T[] {
  const seen = new Set(prev.map(key));
  const merged = [...prev];
  for (const item of next) {
    const id = key(item);
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(item);
  }
  return merged;
}

/** "EPUB · 1,2 MB · Ana" — o resumo de uma linha do catálogo. */
export function metaLine(parts: { format?: string; size?: number | null; by?: string | null; year?: number | null; language?: string }): string {
  return [
    parts.format?.toUpperCase(),
    parts.size ? mb(parts.size) : null,
    parts.year ? String(parts.year) : null,
    parts.language ? parts.language.toUpperCase() : null,
    parts.by ? `por ${parts.by}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Cor verde legível para o indicador "Na estante" (contraste AA no claro e no escuro, sem hex em telas .tsx). */
export const shelfBadgeColor = (isLight: boolean) => (isLight ? '#1F7A43' : '#6EC98A');

/** Cores suaves derivadas do acento para os chips de filtro ativos (ex.: "Português ×", "CBZ ×"). */
export function activeFilterChipTone(bg: string, text: string, accent: string, isLight: boolean) {
  return {
    bg: mix(bg, accent, isLight ? 0.14 : 0.24),
    fg: mix(text, accent, isLight ? 0.55 : 0.34),
  };
}
