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
