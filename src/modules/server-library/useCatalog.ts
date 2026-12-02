import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLibrary, type LibraryBook } from '@/data/server/library';
import { mergePage } from './logic';

export function useCatalog(query: string, enabled: boolean) {
  // ---- catálogo ----
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState(0);
  const [bookState, setBookState] = useState<'idle' | 'loading' | 'more'>('idle');
  const [bookError, setBookError] = useState<string | null>(null);
  const bookReq = useRef(0);

  const loadBooks = useCallback(
    async (offset: number) => {
      const id = ++bookReq.current;
      setBookState(offset ? 'more' : 'loading');
      setBookError(null);
      if (!offset) {
        setBooks([]);
        setTotal(0);
        setNextOffset(0);
      }
      try {
        const r = await fetchLibrary(query, offset);
        if (id !== bookReq.current) return;
        setBooks((prev) => (offset ? mergePage(prev, r.books, (b) => b.id) : r.books));
        setTotal(r.total);
        setNextOffset(offset + r.books.length);
      } catch (e) {
        if (id === bookReq.current) setBookError(e instanceof Error ? e.message : String(e));
      } finally {
        if (id === bookReq.current) setBookState('idle');
      }
    },
    [query],
  );
  useEffect(() => {
    if (enabled) void loadBooks(0);
    return () => { bookReq.current++; };
  }, [enabled, loadBooks]);

  return { books, total, nextOffset, bookState, bookError, bookReq, loadBooks };
}
