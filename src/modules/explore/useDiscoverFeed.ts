import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/core/i18n';
import { fetchBecauseYouRead, fetchDiscoverRecommendations, fetchMoreByAuthor, fetchSeriesNext } from '@/data/discover/api';
import { buildTasteProfile, pickAnchorBook, pickFavoriteAuthor, pickSeriesToContinue } from '@/data/discover/profile';
import type { DiscoverFeedMode, RecommendedBook } from '@/data/discover/types';
import type { DismissedRecommendation } from '@/domain/actions';
import type { Book } from '@/domain/types';

export function useDiscoverFeed({ books, dismissed, tab, genreId, curatedId, debouncedQuery, serverConnected }: {
  books: readonly Book[]; dismissed: readonly DismissedRecommendation[]; tab: DiscoverFeedMode;
  genreId?: string; curatedId?: string; debouncedQuery: string; serverConnected: boolean;
}) {
  const t = useT();
  // Estado do motor de recomendações de NOVOS livros
  const [recommendations, setRecommendations] = useState<RecommendedBook[]>([]);
  const [becauseYouRead, setBecauseYouRead] = useState<RecommendedBook[]>([]);
  const [moreByAuthor, setMoreByAuthor] = useState<RecommendedBook[]>([]);
  const [seriesNext, setSeriesNext] = useState<RecommendedBook[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [recsError, setRecsError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const reqIdRef = useRef(0);

  const profile = useMemo(() => buildTasteProfile(books, dismissed), [books, dismissed]);
  const anchorBook = useMemo(() => pickAnchorBook(books), [books]);
  const seriesTarget = useMemo(() => pickSeriesToContinue(books), [books]);
  const favAuthor = useMemo(
    () => pickFavoriteAuthor(profile, anchorBook?.author),
    [profile, anchorBook?.author],
  );
  // Evita repetir no trilho "Mais de [Autor]" livros que já aparecem em "Continue a série"
  const visibleMoreByAuthor = useMemo(() => {
    if (!seriesNext.length) return moreByAuthor;
    const seen = new Set(seriesNext.map((s) => s.id));
    return moreByAuthor.filter((item) => !seen.has(item.id));
  }, [moreByAuthor, seriesNext]);

  const loadRecommendations = useCallback(
    async (opts?: { force?: boolean; signal?: AbortSignal }) => {
      const myReq = ++reqIdRef.current;
      if (opts?.force) setRefreshing(true);
      else setLoadingRecs(true);
      setRecsError(null);

      try {
        const items = await fetchDiscoverRecommendations({
          mode: tab,
          profile,
          genreId,
          curatedId: curatedId,
          query: debouncedQuery,
          serverConnected,
          forceRefresh: opts?.force,
          signal: opts?.signal,
        });
        if (myReq !== reqIdRef.current) return;
        setRecommendations(items);
      } catch (err) {
        if (myReq !== reqIdRef.current) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setRecsError(t('explore.discover.offlineError'));
      } finally {
        if (myReq === reqIdRef.current) {
          setLoadingRecs(false);
          setRefreshing(false);
        }
      }
    },
    [tab, profile, genreId, curatedId, debouncedQuery, serverConnected, t],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRecommendations({ signal: controller.signal });
    return () => controller.abort();
  }, [loadRecommendations, retryCount]);

  // Prateleira dedicada "Porque você leu [Livro X]"
  useEffect(() => {
    if (!anchorBook) {
      setBecauseYouRead([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    void fetchBecauseYouRead(
      {
        id: anchorBook.id,
        title: anchorBook.title,
        author: anchorBook.author,
        genre: anchorBook.genre,
      },
      profile,
      controller.signal,
    )
      .then((items) => {
        if (active) setBecauseYouRead(items);
      })
      .catch(() => {
        if (active) setBecauseYouRead([]);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [anchorBook, profile]);

  // Prateleira dedicada "Mais de [Autor Favorito]"
  useEffect(() => {
    if (!favAuthor) {
      setMoreByAuthor([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    void fetchMoreByAuthor(favAuthor.author, favAuthor.genreId, profile, controller.signal)
      .then((items) => {
        if (active) setMoreByAuthor(items);
      })
      .catch(() => {
        if (active) setMoreByAuthor([]);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [favAuthor, profile]);

  // Prateleira dedicada "Continue a série [Série]"
  useEffect(() => {
    if (!seriesTarget) {
      setSeriesNext([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    void fetchSeriesNext(seriesTarget, profile, controller.signal)
      .then((items) => {
        if (active) setSeriesNext(items);
      })
      .catch(() => {
        if (active) setSeriesNext([]);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [seriesTarget, profile]);

  return { recommendations, becauseYouRead, moreByAuthor, seriesNext, loadingRecs, refreshing, recsError,
    setRecommendations, setBecauseYouRead, setMoreByAuthor, setSeriesNext, setRetryCount,
    profile, anchorBook, seriesTarget, favAuthor, visibleMoreByAuthor, loadRecommendations };
}
