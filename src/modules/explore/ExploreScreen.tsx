import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import type { CuratedTopic, DiscoverFeedMode, RecommendedBook } from '@/data/discover/types';
import { useServer } from '@/data/server/session';
import { COLL, type DismissedRecommendation } from '@/domain/actions';
import { bookQueryPredicate, shelfPredicate } from '@/domain/shelves';
import { seriesGroups } from '@/domain/series';
import type { Book, Collection, SmartShelf } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { normalizeGenre } from '@/visual-engine/generators/seed';
import { CuratedCollectionSection } from './CuratedCollection';
import type { FeaturedBannerItem } from './FeaturedBook';
import { GenreShelf } from './GenreShelf';
import { RecommendedBookSheet, recommendedToVisualBook } from './RecommendedBookSheet';
import { SmartShelfEditor } from './SmartShelfEditor';
import { DismissedSheet } from './DismissedSheet';
import { DiscoverSearchField, DiscoverTabs, FeaturedArea, LocalResults, MainRail, SelectableChips, TitledRail } from './ExploreSections';
import { useDiscoverFeed } from './useDiscoverFeed';
import { useBooks } from '@/domain/books';

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function ExploreScreen() {
  const nav = useNav();
  const t = useT();
  const { accent } = useTheme();
  const books = useBooks();
  const lists = useDocs<Collection>(COLL.collections);
  const savedShelves = useDocs<SmartShelf>(COLL.shelves);
  const dismissed = useDocs<DismissedRecommendation>(COLL.discoverDismissed);
  const serverConnected = useServer((s) => Boolean(s.token));


  const [tab, setTab] = useState<DiscoverFeedMode>('forYou');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounced(query.trim(), 320);

  const [genreId, setGenreId] = useState<string>();
  const [genreLabel, setGenreLabel] = useState<string>();
  const [curatedTopic, setCuratedTopic] = useState<CuratedTopic | null>(null);
  const [seriesId, setSeriesId] = useState<string>();
  const [shelfId, setShelfId] = useState<string>();
  const [editor, setEditor] = useState<{ shelf?: SmartShelf } | null>(null);
  const [selectedRec, setSelectedRec] = useState<RecommendedBook | null>(null);
  const [dismissedOpen, setDismissedOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const { recommendations, becauseYouRead, seriesNext, loadingRecs, refreshing, recsError,
    setRecommendations, setBecauseYouRead, setMoreByAuthor, setSeriesNext, setRetryCount,
    profile, anchorBook, seriesTarget, favAuthor, visibleMoreByAuthor, loadRecommendations } = useDiscoverFeed({
      books, dismissed, tab, genreId, curatedId: curatedTopic?.id, debouncedQuery, serverConnected,
    });

  const activeShelf = savedShelves.find((shelf) => shelf.id === shelfId);
  const series = useMemo(() => seriesGroups(books), [books]);
  const activeSeries = series.find((group) => group.key === seriesId);

  const localResults = useMemo(() => {
    const saved = shelfPredicate(activeShelf?.filter);
    const matchesQuery = bookQueryPredicate(query);
    const matches = (activeSeries?.books ?? books).filter((book) => {
      if (!saved(book)) return false;
      if (genreId && normalizeGenre(book.genre) !== genreId) return false;
      return matchesQuery(book);
    });
    return activeSeries ? matches : matches.sort((a, b) => b.rating - a.rating);
  }, [books, query, genreId, activeShelf, activeSeries]);

  const featuredItems = useMemo<FeaturedBannerItem[]>(() => {
    if (!recommendations.length) return [];
    const withCover = recommendations.filter((r) => Boolean(r.coverUrl));
    const pool = (withCover.length >= 2 ? withCover : recommendations).slice(0, 4);
    return pool.map((rec) => ({
      book: recommendedToVisualBook(rec),
      eyebrow: rec.reason.toUpperCase(),
      ctaLabel: t('explore.discover.ctaBook'),
      onPress: () => setSelectedRec(rec),
    }));
  }, [recommendations, t]);

  const railRecs = useMemo(() => {
    if (genreId || curatedTopic || debouncedQuery.length >= 2) return recommendations;
    const featuredIds = new Set(featuredItems.map((f) => f.book.id));
    const rest = recommendations.filter((r) => !featuredIds.has(r.id));
    return rest.length >= 3 ? rest : recommendations;
  }, [recommendations, featuredItems, genreId, curatedTopic, debouncedQuery]);

  const selectShelf = (id?: string) => {
    setShelfId(id);
    setGenreId(undefined);
    setGenreLabel(undefined);
    setCuratedTopic(null);
    setSeriesId(undefined);
    setQuery('');
  };

  const clearDiscoverFilter = () => {
    setGenreId(undefined);
    setGenreLabel(undefined);
    setCuratedTopic(null);
    setQuery('');
  };

  const retry = () => setRetryCount((n) => n + 1);
  /** As prateleiras dedicadas só aparecem sem gênero, tópico ou busca. */
  const unfiltered = !genreId && !curatedTopic && debouncedQuery.length < 2;

  const railTitle = curatedTopic
    ? curatedTopic.title
    : debouncedQuery.length >= 2
      ? t('explore.discover.searchResults', { query: debouncedQuery })
      : genreLabel
        ? t('explore.discover.newInGenre', { genre: genreLabel })
        : tab === 'newest'
          ? t('explore.discover.railNewest')
          : tab === 'topRated'
            ? t('explore.discover.railTopRated')
            : profile.hasHistory
              ? t('explore.discover.railForYou')
              : t('explore.discover.railStarter');

  const hasLocalFilter = Boolean(activeShelf || activeSeries || (books.length > 0 && (debouncedQuery.length >= 2 || genreId)));
  const heroIsBanner = unfiltered && (loadingRecs || featuredItems.length > 0 || Boolean(recsError));
  const showMainRail = !unfiltered || !heroIsBanner || showMore;
  const hasMoreVitrine =
    unfiltered &&
    (Boolean(heroIsBanner) ||
      Boolean(anchorBook && becauseYouRead.length) ||
      Boolean(favAuthor && visibleMoreByAuthor.length) ||
      Boolean(seriesTarget && seriesNext.length) ||
      lists.length > 0 ||
      savedShelves.length > 0 ||
      series.length > 0 ||
      dismissed.length > 0);

  return (
    <Screen
      tabBar
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={accent}
          colors={[accent]}
          onRefresh={() => void loadRecommendations({ force: true })}
        />
      }
    >
      {/* Cabeçalho nativo limpo */}
      <Reveal style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="display">{t('explore.discover.title')}</Text>
          <Text variant="small" color="dim" style={{ marginTop: 2 }}>
            {profile.hasHistory && profile.topGenres[0]
              ? t('explore.discover.subtitleTaste', { genre: profile.topGenres[0].label })
              : t('explore.discover.subtitle')}
          </Text>
        </View>
        <IconButton
          icon={searchOpen ? 'close' : 'search'}
          label={searchOpen ? t('common.close') : t('explore.searchLabel')}
          onPress={() => {
            haptic.tap();
            setSearchOpen((open) => {
              if (open) setQuery('');
              return !open;
            });
          }}
        />
      </Reveal>

      {/* Abas de curadoria: Para você | Novidades | Mais lidos */}
      <DiscoverTabs
        tab={tab}
        onChange={(next) => {
          setTab(next);
          setCuratedTopic(null);
        }}
      />

      {/* Busca expansível */}
      {searchOpen || query.length > 0 ? <DiscoverSearchField query={query} onChange={setQuery} autoFocus={searchOpen} /> : null}

      {/* 1. Uma âncora acima da dobra: banner OU trilho */}
      {unfiltered ? <FeaturedArea loading={loadingRecs} items={featuredItems} error={recsError} onRetry={retry} /> : null}

      {/* 2. Explore por gênero — 7 lombadas táteis Skia */}
      <Reveal i={3}>
        <GenreShelf
          selectedGenreId={genreId}
          onSelectGenre={(id, label) => {
            haptic.tap();
            setCuratedTopic(null);
            setGenreId(id);
            setGenreLabel(label);
          }}
          onSeeAll={clearDiscoverFilter}
        />
      </Reveal>

      {showMainRail ? (
        <MainRail
          title={railTitle}
          items={railRecs}
          loading={loadingRecs}
          filtered={Boolean(curatedTopic || genreId || debouncedQuery.length >= 2)}
          canClear={Boolean(curatedTopic || genreId || debouncedQuery)}
          error={recsError}
          onSelect={setSelectedRec}
          onClear={clearDiscoverFilter}
          onRetry={retry}
        />
      ) : null}

      {unfiltered && showMore ? (
        <>
          {anchorBook && becauseYouRead.length > 0 ? (
            <TitledRail title={t('explore.discover.becauseYouRead', { title: anchorBook.title })} items={becauseYouRead} onSelect={setSelectedRec} />
          ) : null}
          {favAuthor && visibleMoreByAuthor.length > 0 ? (
            <TitledRail title={t('explore.discover.moreByAuthor', { author: favAuthor.author })} items={visibleMoreByAuthor} onSelect={setSelectedRec} />
          ) : null}
          {seriesTarget && seriesNext.length > 0 ? (
            <TitledRail title={t('explore.discover.continueSeries', { series: seriesTarget.series })} items={seriesNext} onSelect={setSelectedRec} />
          ) : null}
        </>
      ) : null}

      {(!unfiltered || showMore) ? (
      <Reveal i={4}>
        <CuratedCollectionSection
          collections={lists}
          selectedCuratedId={curatedTopic?.id}
          onSelectCuratedTopic={(topic) => {
            haptic.tap();
            setGenreId(undefined);
            setGenreLabel(undefined);
            setCuratedTopic((current) => (current?.id === topic.id ? null : topic));
          }}
          onOpenUserCollection={(collectionId) => nav.navigate('Collections', { collectionId })}
          onSeeAll={() => nav.navigate('Collections', { mode: 'collections' })}
        />
      </Reveal>
      ) : null}

      {/* 6. Já na sua estante (quando filtrado) */}
      {hasLocalFilter ? (
        <LocalResults
          title={activeSeries?.name ?? activeShelf?.name ?? t('explore.discover.alreadyInShelf')}
          books={localResults}
          inSeries={Boolean(activeSeries)}
        />
      ) : null}

      {(!unfiltered || showMore) ? (
      <View style={{ gap: 8, marginTop: 26 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text variant="title">{t('explore.shelves')}</Text>
          <Button label={t('explore.newShelf')} icon="plus" size="sm" onPress={() => setEditor({})} />
        </View>
        {savedShelves.length ? (
          <SelectableChips
            chips={[undefined, ...savedShelves].map((shelf) => ({
              key: shelf?.id ?? 'all-shelves',
              label: shelf?.name ?? t('explore.noShelf'),
              selected: shelf?.id === activeShelf?.id,
              onPress: () => selectShelf(shelf?.id),
            }))}
          />
        ) : (
          <Text variant="small" color="dim">
            {t('explore.shelfHint')}
          </Text>
        )}
        {activeShelf ? (
          <Button
            label={t('explore.editShelf')}
            variant="ghost"
            style={{ alignSelf: 'flex-start' }}
            onPress={() => setEditor({ shelf: activeShelf })}
          />
        ) : null}
      </View>
      ) : null}

      {(!unfiltered || showMore) && series.length ? (
        <View style={{ gap: 8, marginTop: 20 }}>
          <Text variant="title">{t('explore.series')}</Text>
          <SelectableChips
            chips={[undefined, ...series].map((group) => ({
              key: group ? `series:${group.key}` : 'all-series',
              label: group?.name ?? t('explore.allSeries'),
              selected: group?.key === activeSeries?.key,
              onPress: () => setSeriesId(group?.key),
            }))}
          />
        </View>
      ) : null}

      {(!unfiltered || showMore) && dismissed.length > 0 ? (
        <View style={{ marginTop: 20, alignItems: 'flex-start' }}>
          <Button
            label={t('explore.discover.manageDismissed', { n: dismissed.length })}
            variant="ghost"
            size="sm"
            onPress={() => setDismissedOpen(true)}
          />
        </View>
      ) : null}

      {unfiltered && hasMoreVitrine ? (
        <View style={{ marginTop: 20, alignItems: 'flex-start' }}>
          <Button
            label={t(showMore ? 'explore.discover.showLess' : 'explore.discover.showMore')}
            variant="ghost"
            size="sm"
            onPress={() => setShowMore((open) => !open)}
          />
        </View>
      ) : null}

      <RecommendedBookSheet
        book={selectedRec}
        onClose={() => setSelectedRec(null)}
        onOpenSavedBook={(bookId) => nav.navigate('BookDetail', { bookId })}
        onOpenReader={(bookId) => nav.navigate('Reader', { bookId })}
        onOpenServerLibrary={(searchQuery, targetTab) =>
          nav.navigate('ServerLibrary', { query: searchQuery, tab: targetTab })
        }
        onDismissed={(bookId) => {
          setRecommendations((prev) => prev.filter((item) => item.id !== bookId));
          setBecauseYouRead((prev) => prev.filter((item) => item.id !== bookId));
          setMoreByAuthor((prev) => prev.filter((item) => item.id !== bookId));
          setSeriesNext((prev) => prev.filter((item) => item.id !== bookId));
        }}
      />

      <DismissedSheet
        open={dismissedOpen}
        items={dismissed}
        onClose={() => setDismissedOpen(false)}
        onRestored={() => setRetryCount((n) => n + 1)}
      />

      {editor ? (
        <SmartShelfEditor
          shelf={editor.shelf}
          books={books}
          onClose={() => setEditor(null)}
          onSaved={(shelf) => {
            selectShelf(shelf.id);
            setEditor(null);
          }}
          onDeleted={() => {
            selectShelf();
            setEditor(null);
          }}
        />
      ) : null}
    </Screen>
  );
}
