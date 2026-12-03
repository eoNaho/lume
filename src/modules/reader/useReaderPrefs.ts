import { useCallback, useMemo } from 'react';
import { usePrefs, type Prefs } from '@/core/prefs';
import { docStore } from '@/data/docStore';
import { useDoc } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { effectiveReaderPrefs, snapshotBookValues, splitReaderPatch, type BookReaderSettings } from '@/domain/readerSettings';

/**
 * Preferências de leitura deste livro: as globais com os ajustes "só neste livro" por cima.
 * `set` grava cada chave no lugar certo (no livro, se o modo por livro estiver ligado; senão, no global).
 */
export function useReaderPrefs(bookId: string) {
  const prefs = usePrefs((s) => s.prefs);
  const setGlobal = usePrefs((s) => s.set);
  const own = useDoc<BookReaderSettings>(COLL.readerSettings, bookId);
  const effective = useMemo(() => effectiveReaderPrefs(prefs, own), [prefs, own]);

  const set = useCallback(
    (patch: Partial<Omit<Prefs, 'id'>>) => {
      const { book, global } = splitReaderPatch(patch, !!own);
      if (Object.keys(global).length) setGlobal(global);
      if (own && Object.keys(book).length) void docStore.put<BookReaderSettings>(COLL.readerSettings, { id: bookId, values: { ...own.values, ...book } });
    },
    [own, bookId, setGlobal],
  );

  /** Ligar parte do que está na tela agora; desligar volta aos ajustes globais. */
  const setPerBook = useCallback(
    (on: boolean) =>
      on
        ? docStore.put<BookReaderSettings>(COLL.readerSettings, { id: bookId, values: snapshotBookValues(effective) })
        : docStore.remove(COLL.readerSettings, bookId),
    [bookId, effective],
  );

  return { prefs: effective, set, perBook: !!own, setPerBook };
}
