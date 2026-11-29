import { useCallback, useSyncExternalStore } from 'react';
import { docStore, type Doc } from './docStore';

/** Lista reativa de uma coleção. Re-renderiza só quando a coleção muda. */
export function useDocs<T extends Doc>(collection: string): readonly T[] {
  const subscribe = useCallback((fn: () => void) => docStore.subscribe(collection, fn), [collection]);
  const get = useCallback(() => docStore.snapshot<T>(collection), [collection]);
  return useSyncExternalStore(subscribe, get, get);
}

/** Um documento reativo pelo id. */
export function useDoc<T extends Doc>(collection: string, id: string | undefined): T | undefined {
  const list = useDocs<T>(collection);
  return id ? list.find((d) => d.id === id) : undefined;
}
