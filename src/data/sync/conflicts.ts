/**
 * Conflito de sincronização: uma versão que a pessoa tinha neste aparelho foi substituída por outra,
 * mais nova, vinda de outro aparelho. A regra de vencedor não muda (vence a gravação mais recente);
 * isto só torna a perda visível e permite voltar atrás.
 */

/** Um documento local que a nuvem sobrescreveu. */
export interface Replaced {
  collection: string;
  id: string;
  localJson: string;
  remoteJson: string;
  remoteDeleted: boolean;
  /** A versão local ainda não tinha sido enviada. */
  localDirty: boolean;
}

export interface SyncConflict {
  key: string;
  collection: string;
  id: string;
  /** Nome legível do item (título, nome ou trecho). */
  title: string;
  /** A versão que ficou para trás, para "manter a minha". */
  localJson: string;
  at: number;
}

export const docKey = (collection: string, id: string) => `${collection}/${id}`;

/** Título legível a partir do JSON do documento. */
export function docTitle(json: string, fallback: string): string {
  try {
    const d = JSON.parse(json) as { title?: unknown; name?: unknown; quote?: unknown };
    const t = [d.title, d.name, d.quote].find((v) => typeof v === 'string' && v.trim());
    return t ? String(t).trim().slice(0, 60) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Das substituições feitas no pull, quais são conflitos de verdade: a versão local tinha sido
 * enviada nesta rodada (`pushedKeys`) ou ainda estava por enviar, e o conteúdo é diferente.
 */
/**
 * Coleções em que vencer a gravação mais recente é exatamente o certo e não há o que "manter":
 * o progresso de leitura (a página mais recente lida, em qualquer aparelho).
 */
export const SILENT_COLLECTIONS: ReadonlySet<string> = new Set(['progress', 'listening']);

export function detectConflicts(replaced: readonly Replaced[], pushedKeys: ReadonlySet<string>, now: number): SyncConflict[] {
  const out: SyncConflict[] = [];
  for (const r of replaced) {
    if (SILENT_COLLECTIONS.has(r.collection)) continue;
    const key = docKey(r.collection, r.id);
    if (!r.localDirty && !pushedKeys.has(key)) continue;
    if (!r.remoteDeleted && r.localJson === r.remoteJson) continue;
    out.push({ key, collection: r.collection, id: r.id, title: docTitle(r.localJson, r.id), localJson: r.localJson, at: now });
  }
  return out;
}
