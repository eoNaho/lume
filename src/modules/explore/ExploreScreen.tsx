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
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { fetchDiscoverRecommendations } from '@/data/discover/api';
import { CURATED_TOPICS } from '@/data/discover/catalog';
import { buildTasteProfile } from '@/data/discover/profile';
import type { CuratedTopic, DiscoverFeedMode, RecommendedBook } from '@/data/discover/types';
import { useServer } from '@/data/server/session';
import { COLL } from '@/domain/actions';
import { matchesBookQuery, shelfPredicate } from '@/domain/shelves';
import { seriesGroups, volumeOf } from '@/domain/series';
import type { Book, Collection, SmartShelf } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { rise, stagger } from '@/ui/motion';
import { FONT_FAMILY } from '@/visual-engine/fonts';
import { normalizeGenre } from '@/visual-engine/generators/seed';
import { VISUAL_TOKENS } from '@/visual-engine/tokens';
import { CuratedCollectionSection } from './CuratedCollection';
import { FeaturedBookCarousel, type FeaturedBannerItem } from './FeaturedBook';
import { GenreShelf } from './GenreShelf';
import { RecommendedBookSheet, recommendedToVisualBook } from './RecommendedBookSheet';
import { SmartShelfEditor } from './SmartShelfEditor';

const DISCOVER_TABS: readonly { id: DiscoverFeedMode; label: string }[] = [
  { id: 'forYou', label: 'Para você' },
  { id: 'newest', label: 'Novidades' },
  { id: 'topRated', label: 'Mais lidos' },
];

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
  const { c, accent, isLight } = useTheme();
  const books = useDocs<Book>(COLL.books);
  const lists = useDocs<Collection>(COLL.collections);
  const savedShelves = useDocs<SmartShelf>(COLL.shelves);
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

  // Estado do motor de recomendações de NOVOS livros
  const [recommendations, setRecommendations] = useState<RecommendedBook[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [recsError, setRecsError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const reqIdRef = useRef(0);

  const profile = useMemo(() => buildTasteProfile(books), [books]);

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
        setRecsError('Sem conexão para buscar novos livros agora.');
      } finally {
        if (myReq === reqIdRef.current) {
          setLoadingRecs(false);
          setRefreshing(false);
        }
      }
    },
    [tab, profile, genreId, curatedTopic?.id, debouncedQuery, serverConnected],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRecommendations({ signal: controller.signal });
    return () => controller.abort();
  }, [loadRecommendations, retryCount]);

  // Filtro local (estante, prateleiras inteligentes, séries)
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

  // Top 4 recomendações com capa real vão para o EditorialBanner em destaque
  const featuredItems = useMemo<FeaturedBannerItem[]>(() => {
    if (!recommendations.length) return [];
    const withCover = recommendations.filter((r) => Boolean(r.coverUrl));
    const pool = (withCover.length >= 2 ? withCover : recommendations).slice(0, 4);
    return pool.map((rec) => ({
      book: recommendedToVisualBook(rec),
      eyebrow: rec.reason.toUpperCase(),
      ctaLabel: 'Conhecer livro →',
      onPress: () => setSelectedRec(rec),
    }));
  }, [recommendations]);

  // Restante das recomendações aparece na vitrine horizontal (ou todas quando filtrado por gênero/busca/curadoria)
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
      ? `Novos livros para “${debouncedQuery}”`
      : genreLabel
        ? `Novos em ${genreLabel}`
        : tab === 'newest'
          ? 'Lançamentos e novidades'
          : tab === 'topRated'
            ? 'Mais lidos e bem avaliados'
            : profile.hasHistory
              ? 'Recomendados para você'
              : 'Sugestões para começar';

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
      {/* Cabeçalho editorial */}
      <Reveal style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontFamily: FONT_FAMILY.serifMedium,
              fontSize: 32,
              lineHeight: 38,
              color: c.text,
              letterSpacing: -0.3,
            }}
          >
            Descobrir
          </Text>
          <Text variant="small" color="dim" style={{ marginTop: 2 }}>
            {profile.hasHistory && profile.topGenres[0]
              ? `Baseado no seu gosto por ${profile.topGenres[0].label}`
              : 'Encontre sua próxima leitura'}
          </Text>
        </View>
        <IconButton
          icon={searchOpen ? 'close' : 'search'}
          label={searchOpen ? 'Fechar busca' : 'Buscar novos livros'}
          onPress={() => {
            haptic.tap();
            setSearchOpen((open) => {
              if (open) setQuery('');
              return !open;
            });
          }}
        />
      </Reveal>

      {/* Pílulas de curadoria editorial: Para você | Novidades | Mais lidos */}
      <Reveal i={1} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
        {DISCOVER_TABS.map((item) => {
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

      {/* Busca expansível (busca novos livros na Open Library + estante local) */}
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
              placeholder="Buscar novos livros, autores ou temas"
              placeholderTextColor={c.faint}
              accessibilityLabel="Buscar novos livros"
              autoFocus={searchOpen}
              returnKeyType="search"
              style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 14 }}
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Limpar texto da busca"
                onPress={() => setQuery('')}
                hitSlop={10}
              >
                <Icon name="close" size={16} color={c.dim} />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* 1. Banner Editorial em destaque com livros NOVOS e capas reais em 2.5D */}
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
              Selecionando novos livros para você…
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
            <Text style={{ fontFamily: FONT_FAMILY.serifMedium, fontSize: 20, color: c.text }}>
              Recomendações indisponíveis
            </Text>
            <Text variant="small" color="dim">
              {recsError}
            </Text>
            <Button
              label="Tentar novamente"
              variant="accent"
              size="sm"
              style={{ alignSelf: 'flex-start' }}
              onPress={() => setRetryCount((n) => n + 1)}
            />
          </View>
        ) : null}
      </Reveal>

      {/* 2. Explore por gênero — 7 lombadas editoriais táteis na prateleira Skia */}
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

      {/* 3. Vitrine de novos livros recomendados (filtrada por perfil, gênero, busca ou curadoria) */}
      <View style={{ marginTop: 20 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, gap: 8 }}>
          <Text
            style={{
              fontFamily: FONT_FAMILY.serifMedium,
              fontSize: 21,
              lineHeight: 26,
              color: c.text,
              flex: 1,
            }}
          >
            {railTitle}
          </Text>
          {curatedTopic || genreId || debouncedQuery.length >= 2 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar filtro de descoberta"
              onPress={clearDiscoverFilter}
              hitSlop={10}
              style={{ minHeight: 36, justifyContent: 'center' }}
            >
              <Text variant="small" color="accent" weight={600}>
                Limpar
              </Text>
            </Pressable>
          ) : loadingRecs ? (
            <ActivityIndicator size="small" color={accent} />
          ) : (
            <Text variant="small" color="dim">
              {railRecs.length} {railRecs.length === 1 ? 'livro' : 'livros'}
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
              <Animated.View entering={k < 6 ? rise(60 + stagger(k, 35, 6)) : undefined}>
                <PressableScale
                  pressedScale={0.98}
                  accessibilityLabel={`${item.title}, de ${item.author}. ${item.reason}`}
                  onPress={() => {
                    haptic.tap();
                    setSelectedRec(item);
                  }}
                  style={{ width: 112 }}
                >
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
                        borderColor: 'rgba(255,255,255,0.08)',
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
              {recsError ?? 'Nenhum livro novo encontrado para este filtro.'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Tentar novamente" size="sm" onPress={() => setRetryCount((n) => n + 1)} />
              {curatedTopic || genreId || debouncedQuery ? (
                <Button label="Limpar filtro" variant="ghost" size="sm" onPress={clearDiscoverFilter} />
              ) : null}
            </View>
          </View>
        )}
      </View>

      {/* 4. Coleções curadas (curadorias reais com novos livros + coleções da estante) */}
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

      {/* 5. Na sua estante (aparece quando filtrado por busca, gênero, prateleira ou série local) */}
      {hasLocalFilter ? (
        <View style={{ marginTop: 24 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <Text
              style={{
                fontFamily: FONT_FAMILY.serifMedium,
                fontSize: 21,
                lineHeight: 26,
                color: c.text,
                flex: 1,
                marginRight: 12,
              }}
            >
              {activeSeries?.name ?? activeShelf?.name ?? 'Já na sua estante'}
            </Text>
            <Text variant="small" color="dim">
              {localResults.length} {localResults.length === 1 ? 'livro' : 'livros'}
            </Text>
          </View>

          {localResults.length === 0 ? (
            <Text variant="small" color="dim">
              Nenhum livro na sua estante corresponde a este filtro.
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
                  accessibilityLabel={`${b.title}, de ${b.author}`}
                  onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
                  style={{ width: 104 }}
                >
                  <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={104} />
                  <Text variant="body" weight={700} size={13} style={{ marginTop: 8 }} numberOfLines={1}>
                    {b.title}
                  </Text>
                  <Text variant="small" color="dim" numberOfLines={1}>
                    {activeSeries && volumeOf(b) !== undefined
                      ? `Volume ${volumeOf(b)}`
                      : `${b.author} · ★ ${b.rating.toFixed(1)}`}
                  </Text>
                </PressableScale>
              )}
            />
          )}
        </View>
      ) : null}

      {/* 6. Prateleiras inteligentes (preservado) */}
      <View style={{ gap: 8, marginTop: 26 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ fontFamily: FONT_FAMILY.serifMedium, fontSize: 21, color: c.text }}>
            Prateleiras inteligentes
          </Text>
          <Button label="Nova prateleira" icon="plus" size="sm" onPress={() => setEditor({})} />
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
                    {shelf?.name ?? 'Sem prateleira'}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        ) : (
          <Text variant="small" color="dim">
            Salve um filtro para reunir livros automaticamente.
          </Text>
        )}
        {activeShelf ? (
          <Button
            label="Editar prateleira"
            variant="ghost"
            style={{ alignSelf: 'flex-start' }}
            onPress={() => setEditor({ shelf: activeShelf })}
          />
        ) : null}
      </View>

      {/* 7. Séries (preservado) */}
      {series.length ? (
        <View style={{ gap: 8, marginTop: 20 }}>
          <Text style={{ fontFamily: FONT_FAMILY.serifMedium, fontSize: 21, color: c.text }}>Séries</Text>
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
                    {group?.name ?? 'Todas'}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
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
