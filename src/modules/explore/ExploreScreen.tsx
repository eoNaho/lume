import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import {
  fetchBecauseYouRead,
  fetchDiscoverRecommendations,
  fetchMoreByAuthor,
  fetchSeriesNext,
} from '@/data/discover/api';
import {
  buildTasteProfile,
  pickAnchorBook,
  pickFavoriteAuthor,
  pickSeriesToContinue,
} from '@/data/discover/profile';
import type { CuratedTopic, DiscoverFeedMode, RecommendedBook } from '@/data/discover/types';
import { useServer } from '@/data/server/session';
import { COLL, restoreDismissedRecommendation, type DismissedRecommendation } from '@/domain/actions';
import { matchesBookQuery, shelfPredicate } from '@/domain/shelves';
import { seriesGroups, volumeOf } from '@/domain/series';
import type { Book, Collection, SmartShelf } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { haptic } from '@/ui/haptics';
import { rise, stagger } from '@/ui/motion';
import { normalizeGenre } from '@/visual-engine/generators/seed';
import { VISUAL_TOKENS } from '@/visual-engine/tokens';
import { CuratedCollectionSection } from './CuratedCollection';
import { FeaturedBookCarousel, type FeaturedBannerItem } from './FeaturedBook';
import { GenreShelf } from './GenreShelf';
import { RecommendedBookSheet, recommendedToVisualBook } from './RecommendedBookSheet';
import { SmartShelfEditor } from './SmartShelfEditor';

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function RecommendationCard({
  item,
  index,
  onPress,
}: {
  item: RecommendedBook;
  index: number;
  onPress: () => void;
}) {
  const t = useT();
  const { c, accent } = useTheme();
  return (
    <Animated.View entering={index < 6 ? rise(60 + stagger(index, 35, 6)) : undefined}>
      <PressableScale
        pressedScale={0.98}
        accessibilityLabel={`${item.title}, ${item.author}. ${item.reason}`}
        onPress={onPress}
        style={{ width: 112 }}
      >
        <View style={{ width: 112, height: 168 }}>
          {item.coverUrl ? (
            <Image
              source={
                item.coverHeaders
                  ? { uri: item.coverUrl, headers: item.coverHeaders }
                  : { uri: item.coverUrl }
              }
              resizeMode="cover"
              style={{
                width: 112,
                height: 168,
                borderRadius: 8,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
              }}
            />
          ) : (
            <Cover
              cover={{ bg: '#172431', fg: '#EAE3D7', shape: 'arch' }}
              title={item.title}
              author={item.author}
              width={112}
            />
          )}
          {item.source === 'server' ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 6,
                left: 6,
                paddingHorizontal: 7,
                paddingVertical: 3,
                borderRadius: 999,
                backgroundColor: accent,
              }}
            >
              <Text variant="caption" weight={700} size={10} color="onAccent">
                {t('explore.rec.onServerBadge')}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="body" weight={700} size={13} style={{ marginTop: 8 }} numberOfLines={1}>
          {item.title}
        </Text>
        <Text variant="small" color="dim" numberOfLines={1}>
          {item.author}
        </Text>
        <Text variant="caption" color="faint" numberOfLines={1} style={{ marginTop: 1 }}>
          {item.rating
            ? `★ ${item.rating.toFixed(1)}${item.year ? ` · ${item.year}` : ''}`
            : item.year
              ? `${item.genre} · ${item.year}`
              : item.genre}
        </Text>
      </PressableScale>
    </Animated.View>
  );
}

export function ExploreScreen() {
  const nav = useNav();
  const t = useT();
  const { c, accent, isLight } = useTheme();
  const books = useDocs<Book>(COLL.books);
  const lists = useDocs<Collection>(COLL.collections);
  const savedShelves = useDocs<SmartShelf>(COLL.shelves);
  const dismissed = useDocs<DismissedRecommendation>(COLL.discoverDismissed);
  const serverConnected = useServer((s) => Boolean(s.token));

  const discoverTabs: readonly { id: DiscoverFeedMode; label: string }[] = [
    { id: 'forYou', label: t('explore.discover.tabForYou') },
    { id: 'newest', label: t('explore.discover.tabNewest') },
    { id: 'topRated', label: t('explore.discover.tabTopRated') },
  ];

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
          curatedId: curatedTopic?.id,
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
    [tab, profile, genreId, curatedTopic?.id, debouncedQuery, serverConnected, t],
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

  const activeShelf = savedShelves.find((shelf) => shelf.id === shelfId);
  const series = useMemo(() => seriesGroups(books), [books]);
  const activeSeries = series.find((group) => group.key === seriesId);

  const localResults = useMemo(() => {
    const saved = shelfPredicate(activeShelf?.filter);
    const matches = (activeSeries?.books ?? books).filter((book) => {
      if (!saved(book)) return false;
      if (genreId && normalizeGenre(book.genre) !== genreId) return false;
      return matchesBookQuery(book, query);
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

  const activePillBg = isLight ? VISUAL_TOKENS.colors.ink : VISUAL_TOKENS.colors.cream;
  const activePillFg = isLight ? VISUAL_TOKENS.colors.cream : VISUAL_TOKENS.colors.ink;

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
      <Reveal i={1} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
        {discoverTabs.map((item) => {
          const active = item.id === tab;
          return (
            <PressableScale
              key={item.id}
              pressedScale={0.97}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (tab !== item.id) haptic.tap();
                setTab(item.id);
                setCuratedTopic(null);
              }}
              style={{
                minHeight: 40,
                paddingHorizontal: 16,
                borderRadius: 20,
                justifyContent: 'center',
                backgroundColor: active ? activePillBg : 'transparent',
              }}
            >
              <Text
                variant="small"
                weight={active ? 700 : 500}
                color={active ? activePillFg : c.dim}
              >
                {item.label}
              </Text>
            </PressableScale>
          );
        })}
      </Reveal>

      {/* Busca expansível */}
      {searchOpen || query.length > 0 ? (
        <View style={{ marginTop: 12 }}>
          <View
            style={{
              height: 48,
              borderRadius: 24,
              backgroundColor: c.surface2,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingHorizontal: 16,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <Icon name="search" size={18} color={c.dim} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('explore.discover.searchPlaceholder')}
              placeholderTextColor={c.faint}
              accessibilityLabel={t('explore.searchLabel')}
              autoFocus={searchOpen}
              returnKeyType="search"
              style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 14 }}
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('explore.discover.clear')}
                onPress={() => setQuery('')}
                hitSlop={10}
              >
                <Icon name="close" size={16} color={c.dim} />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* 1. Banner Editorial em destaque */}
      <Reveal i={2} style={{ marginTop: 14 }}>
        {loadingRecs && featuredItems.length === 0 ? (
          <View
            style={{
              height: VISUAL_TOKENS.metrics.bannerHeight,
              borderRadius: VISUAL_TOKENS.radius.banner,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.border,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              padding: 20,
            }}
          >
            <ActivityIndicator color={accent} />
            <Text variant="small" color="dim">
              {t('explore.discover.loading')}
            </Text>
          </View>
        ) : featuredItems.length > 0 ? (
          <FeaturedBookCarousel items={featuredItems} />
        ) : recsError ? (
          <View
            style={{
              minHeight: 160,
              borderRadius: VISUAL_TOKENS.radius.banner,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.border,
              padding: 20,
              justifyContent: 'center',
              gap: 10,
            }}
          >
            <Text variant="title">{t('explore.discover.unavailableTitle')}</Text>
            <Text variant="small" color="dim">
              {recsError}
            </Text>
            <Button
              label={t('updates.retry')}
              variant="accent"
              size="sm"
              style={{ alignSelf: 'flex-start' }}
              onPress={() => setRetryCount((n) => n + 1)}
            />
          </View>
        ) : null}
      </Reveal>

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

      {/* 3. Vitrine de novos livros recomendados */}
      <View style={{ marginTop: 20 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8 }}>
          <Text variant="title" style={{ flex: 1 }}>
            {railTitle}
          </Text>
          {curatedTopic || genreId || debouncedQuery.length >= 2 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('explore.discover.clear')}
              onPress={clearDiscoverFilter}
              hitSlop={10}
              style={{ minHeight: 36, justifyContent: 'center' }}
            >
              <Text variant="small" color="accent" weight={600}>
                {t('explore.discover.clear')}
              </Text>
            </Pressable>
          ) : loadingRecs ? (
            <ActivityIndicator size="small" color={accent} />
          ) : (
            <Text variant="small" color="dim">
              {t('explore.booksCount', { n: railRecs.length })}
            </Text>
          )}
        </View>

        {loadingRecs && railRecs.length === 0 ? (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[0, 1, 2].map((skeleton) => (
              <View
                key={skeleton}
                style={{
                  width: 112,
                  height: 168,
                  borderRadius: 10,
                  backgroundColor: c.surface2,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              />
            ))}
          </View>
        ) : railRecs.length > 0 ? (
          <FlatList
            horizontal
            data={railRecs}
            keyExtractor={(item) => item.id}
            showsHorizontalScrollIndicator={false}
            initialNumToRender={5}
            windowSize={5}
            contentContainerStyle={{ gap: 14, paddingBottom: 8, paddingHorizontal: 22 }}
            style={{ marginHorizontal: -22 }}
            renderItem={({ item, index: k }) => (
              <RecommendationCard
                item={item}
                index={k}
                onPress={() => {
                  haptic.tap();
                  setSelectedRec(item);
                }}
              />
            )}
          />
        ) : (
          <View
            style={{
              padding: 16,
              borderRadius: 16,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.border,
              gap: 10,
            }}
          >
            <Text variant="small" color="dim">
              {recsError ?? t('explore.empty')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label={t('updates.retry')} size="sm" onPress={() => setRetryCount((n) => n + 1)} />
              {curatedTopic || genreId || debouncedQuery ? (
                <Button label={t('explore.discover.clear')} variant="ghost" size="sm" onPress={clearDiscoverFilter} />
              ) : null}
            </View>
          </View>
        )}
      </View>

      {/* 4. Prateleira dedicada "Porque você leu [Livro X]" */}
      {anchorBook && becauseYouRead.length > 0 && !genreId && !curatedTopic && debouncedQuery.length < 2 ? (
        <View style={{ marginTop: 22 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8 }}>
            <Text variant="title" style={{ flex: 1 }} numberOfLines={1}>
              {t('explore.discover.becauseYouRead', { title: anchorBook.title })}
            </Text>
            <Text variant="small" color="dim">
              {t('explore.booksCount', { n: becauseYouRead.length })}
            </Text>
          </View>
          <FlatList
            horizontal
            data={becauseYouRead}
            keyExtractor={(item) => `byr:${item.id}`}
            showsHorizontalScrollIndicator={false}
            initialNumToRender={5}
            windowSize={5}
            contentContainerStyle={{ gap: 14, paddingBottom: 8, paddingHorizontal: 22 }}
            style={{ marginHorizontal: -22 }}
            renderItem={({ item, index: k }) => (
              <RecommendationCard
                item={item}
                index={k}
                onPress={() => {
                  haptic.tap();
                  setSelectedRec(item);
                }}
              />
            )}
          />
        </View>
      ) : null}

      {/* 4b. Prateleira dedicada "Mais de [Autor Favorito]" */}
      {favAuthor && visibleMoreByAuthor.length > 0 && !genreId && !curatedTopic && debouncedQuery.length < 2 ? (
        <View style={{ marginTop: 22 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8 }}>
            <Text variant="title" style={{ flex: 1 }} numberOfLines={1}>
              {t('explore.discover.moreByAuthor', { author: favAuthor.author })}
            </Text>
            <Text variant="small" color="dim">
              {t('explore.booksCount', { n: visibleMoreByAuthor.length })}
            </Text>
          </View>
          <FlatList
            horizontal
            data={visibleMoreByAuthor}
            keyExtractor={(item) => `author:${item.id}`}
            showsHorizontalScrollIndicator={false}
            initialNumToRender={5}
            windowSize={5}
            contentContainerStyle={{ gap: 14, paddingBottom: 8, paddingHorizontal: 22 }}
            style={{ marginHorizontal: -22 }}
            renderItem={({ item, index: k }) => (
              <RecommendationCard
                item={item}
                index={k}
                onPress={() => {
                  haptic.tap();
                  setSelectedRec(item);
                }}
              />
            )}
          />
        </View>
      ) : null}

      {/* 4c. Prateleira dedicada "Continue a série [Série]" */}
      {seriesTarget && seriesNext.length > 0 && !genreId && !curatedTopic && debouncedQuery.length < 2 ? (
        <View style={{ marginTop: 22 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8 }}>
            <Text variant="title" style={{ flex: 1 }} numberOfLines={1}>
              {t('explore.discover.continueSeries', { series: seriesTarget.series })}
            </Text>
            <Text variant="small" color="dim">
              {t('explore.booksCount', { n: seriesNext.length })}
            </Text>
          </View>
          <FlatList
            horizontal
            data={seriesNext}
            keyExtractor={(item) => `series:${item.id}`}
            showsHorizontalScrollIndicator={false}
            initialNumToRender={5}
            windowSize={5}
            contentContainerStyle={{ gap: 14, paddingBottom: 8, paddingHorizontal: 22 }}
            style={{ marginHorizontal: -22 }}
            renderItem={({ item, index: k }) => (
              <RecommendationCard
                item={item}
                index={k}
                onPress={() => {
                  haptic.tap();
                  setSelectedRec(item);
                }}
              />
            )}
          />
        </View>
      ) : null}

      {/* 5. Coleções curadas */}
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

      {/* 6. Já na sua estante (quando filtrado) */}
      {hasLocalFilter ? (
        <View style={{ marginTop: 24 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <Text variant="title" style={{ flex: 1, marginRight: 12 }}>
              {activeSeries?.name ?? activeShelf?.name ?? t('explore.discover.alreadyInShelf')}
            </Text>
            <Text variant="small" color="dim">
              {t('explore.booksCount', { n: localResults.length })}
            </Text>
          </View>

          {localResults.length === 0 ? (
            <Text variant="small" color="dim">
              {t('explore.emptyShelf')}
            </Text>
          ) : (
            <FlatList
              horizontal
              data={localResults}
              keyExtractor={(b) => b.id}
              showsHorizontalScrollIndicator={false}
              initialNumToRender={5}
              windowSize={5}
              contentContainerStyle={{ gap: 14, paddingBottom: 8, paddingHorizontal: 22 }}
              style={{ marginHorizontal: -22 }}
              renderItem={({ item: b }) => (
                <PressableScale
                  pressedScale={0.98}
                  accessibilityLabel={t('explore.bookA11y', { title: b.title, author: b.author })}
                  onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
                  style={{ width: 104 }}
                >
                  <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={104} />
                  <Text variant="body" weight={700} size={13} style={{ marginTop: 8 }} numberOfLines={1}>
                    {b.title}
                  </Text>
                  <Text variant="small" color="dim" numberOfLines={1}>
                    {activeSeries && volumeOf(b) !== undefined
                      ? t('explore.volume', { n: volumeOf(b)! })
                      : `${b.author} · ★ ${b.rating.toFixed(1)}`}
                  </Text>
                </PressableScale>
              )}
            />
          )}
        </View>
      ) : null}

      {/* 7. Prateleiras inteligentes */}
      <View style={{ gap: 8, marginTop: 26 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text variant="title">{t('explore.shelves')}</Text>
          <Button label={t('explore.newShelf')} icon="plus" size="sm" onPress={() => setEditor({})} />
        </View>
        {savedShelves.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[undefined, ...savedShelves].map((shelf) => {
              const selected = shelf?.id === activeShelf?.id;
              return (
                <PressableScale
                  key={shelf?.id ?? 'all-shelves'}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => selectShelf(shelf?.id)}
                  style={{
                    minHeight: 44,
                    maxWidth: 225,
                    paddingHorizontal: 14,
                    borderRadius: 22,
                    justifyContent: 'center',
                    backgroundColor: selected ? accent : c.surface2,
                  }}
                >
                  <Text variant="small" weight={700} color={selected ? c.onAccent : c.text} numberOfLines={1}>
                    {shelf?.name ?? t('explore.noShelf')}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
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

      {/* 8. Séries */}
      {series.length ? (
        <View style={{ gap: 8, marginTop: 20 }}>
          <Text variant="title">{t('explore.series')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[undefined, ...series].map((group) => {
              const selected = group?.key === activeSeries?.key;
              return (
                <PressableScale
                  key={group ? `series:${group.key}` : 'all-series'}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setSeriesId(group?.key)}
                  style={{
                    minHeight: 44,
                    maxWidth: 225,
                    paddingHorizontal: 14,
                    borderRadius: 22,
                    justifyContent: 'center',
                    backgroundColor: selected ? accent : c.surface2,
                  }}
                >
                  <Text variant="small" weight={700} color={selected ? c.onAccent : c.text} numberOfLines={1}>
                    {group?.name ?? t('explore.allSeries')}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {dismissed.length > 0 ? (
        <View style={{ marginTop: 20, alignItems: 'flex-start' }}>
          <Button
            label={t('explore.discover.manageDismissed', { n: dismissed.length })}
            variant="ghost"
            size="sm"
            onPress={() => setDismissedOpen(true)}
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

      <Sheet
        open={dismissedOpen}
        title={t('explore.discover.dismissedSheetTitle')}
        onClose={() => setDismissedOpen(false)}
      >
        <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
          {dismissed.length === 0 ? (
            <Text variant="small" color="dim">
              {t('explore.discover.dismissedEmpty')}
            </Text>
          ) : (
            dismissed.map((item) => (
              <View
                key={item.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: c.surface2,
                  borderWidth: 1,
                  borderColor: c.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text variant="body" weight={700} size={14} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text variant="caption" color="dim" numberOfLines={1}>
                    {item.author}
                  </Text>
                </View>
                <Button
                  label={t('explore.discover.restoreButton')}
                  size="sm"
                  variant="light"
                  onPress={() => {
                    void restoreDismissedRecommendation(item.id).then(() => {
                      toast.show(t('explore.discover.restoredToast', { title: item.title }));
                      setRetryCount((n) => n + 1);
                    });
                  }}
                />
              </View>
            ))
          )}
        </ScrollView>
      </Sheet>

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
