import type { Collection } from './types';

export function collectionPath(collections: ReadonlyMap<string, Collection>, id: string): Collection[] {
  const collection = collections.get(id);
  if (!collection) return [];
  const path = [collection];
  const seen = new Set([id]);
  let parent = collection.parentId ? collections.get(collection.parentId) : undefined;
  while (parent) {
    // Alterações simultâneas em aparelhos diferentes podem criar um ciclo.
    if (seen.has(parent.id)) return [collection];
    path.push(parent);
    seen.add(parent.id);
    parent = parent.parentId ? collections.get(parent.parentId) : undefined;
  }
  return path.reverse();
}

export function collectionsUnder(collections: ReadonlyMap<string, Collection>, parentId?: string) {
  return [...collections.values()].filter((c) => collectionPath(collections, c.id).at(-2)?.id === parentId);
}

/** Ordem escolhida pela pessoa primeiro (`order`), depois as sem posição por nome. */
export function sortCollections(list: readonly Collection[], locale?: string): Collection[] {
  return [...list].sort((a, b) => {
    if (a.order !== undefined && b.order !== undefined && a.order !== b.order) return a.order - b.order;
    if ((a.order === undefined) !== (b.order === undefined)) return a.order === undefined ? 1 : -1;
    return a.name.localeCompare(b.name, locale);
  });
}

/** Ids na nova ordem depois de subir (-1) ou descer (1) uma coleção entre as irmãs. */
export function reorderedIds(sorted: readonly Collection[], id: string, dir: -1 | 1): string[] {
  const ids = sorted.map((c) => c.id);
  const from = ids.indexOf(id);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  [ids[from], ids[to]] = [ids[to], ids[from]];
  return ids;
}

export function canMoveCollection(collections: ReadonlyMap<string, Collection>, id: string, parentId: string) {
  if (!collections.has(parentId) || id === parentId) return false;
  const seen = new Set([id]);
  let current = collections.get(parentId);
  while (current) {
    if (seen.has(current.id)) return false;
    seen.add(current.id);
    current = current.parentId ? collections.get(current.parentId) : undefined;
  }
  return true;
}
