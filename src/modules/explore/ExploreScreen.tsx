import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { fetchLibrary, libraryCoverSource, type LibraryBook } from '@/data/server/library';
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
import { toVisualBook, type VisualBook } from '@/visual-engine/types';
import { CuratedCollectionSection } from './CuratedCollection';
import { FeaturedBookCarousel, type FeaturedBannerItem } from './FeaturedBook';
import { GenreShelf } from './GenreShelf';
import { SmartShelfEditor } from './SmartShelfEditor';

type DiscoverTab = 'forYou' | 'newest' | 'topRated';

const DISCOVER_TABS: readonly { id: DiscoverTab; label: string }[] = [
  { id: 'forYou', label: 'Para você' },
  { id: 'newest', label: 'Novidades' },
  { id: 'topRated', label: 'Mais lidos' },
];

const EDITORIAL_SHOWCASE_BOOKS: readonly { book: VisualBook; preset: 'fabric' | 'geometric' | 'arch' | 'minimal' }[] = [
  {
    book: {
      id: 'editorial-dias-azuis',
      title: 'Os Dias Azuis',
      author: 'Clara Moura',
      pageCount: 312,
      genres: ['Romance'],
      description: 'Um romance sobre recomeços, silêncio e o que permanece.',
      fallbackColor: '#172431',
      fallbackTextColor: '#EAE3D7',
    },
    preset: 'fabric',
  },
  {
    book: {
      id: 'editorial-mente-silencio',
      title: 'Arquitetura do Silêncio',
      author: 'Rafael Duarte',
      pageCount: 280,
      genres: ['Psicologia'],
      description: 'Ensaios sobre atenção, memória e o ritmo lento da leitura.',
      fallbackColor: '#1B2836',
      fallbackTextColor: '#EAE3D7',
    },
    preset: 'geometric',
  },
  {
    book: {
      id: 'editorial-caderno-vento',
      title: 'Caderno de Vento',
      author: 'Helena Viana',
      pageCount: 148,
      genres: ['Poesia'],
      description: 'Poemas breves sobre a passagem das estações e o mar.',
      fallbackColor: '#431719',
      fallbackTextColor: '#EAE3D7',
    },
    preset: 'arch',
  },
  {
    book: {
      id: 'editorial-forma-uso',
      title: 'Forma & Uso',
      author: 'Laura Nogueira',
      pageCount: 416,
      genres: ['Design'],
      description: 'Tipografia, papel e a beleza silenciosa dos objetos cotidianos.',
      fallbackColor: '#232427',
      fallbackTextColor: '#EAE3D7',
    },
    preset: 'minimal',
  },
];

export function ExploreScreen() {
  const nav = useNav();
  const { c, accent, isLight } = useTheme();
  const books = useDocs<Book>(COLL.books);
  const lists = useDocs<Collection>(COLL.collections);
  const savedShelves = useDocs<SmartShelf>(COLL.shelves);
  const serverToken = useServer((s) => s.token);
  const [serverCatalog, setServerCatalog] = useState<LibraryBook[]>([]);

  useEffect(() => {
    if (!serverToken) {
      setServerCatalog([]);
      return;
    }
    let active = true;
    void fetchLibrary('', 0)
      .then((res) => {
        if (active) setServerCatalog(res.books.slice(0, 12));
      })
      .catch(() => {
        /* offline ou servidor indisponível: segue com livros locais */
      });
    return () => {
      active = false;
    };
  }, [serverToken]);

  const [tab, setTab] = useState<DiscoverTab>('forYou');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [genreId, setGenreId] = useState<string>();
  const [genreLabel, setGenreLabel] = useState<string>();
  const [seriesId, setSeriesId] = useState<string>();
  const [shelfId, setShelfId] = useState<string>();
  const [editor, setEditor] = useState<{ shelf?: SmartShelf } | null>(null);

  const activeShelf = savedShelves.find((shelf) => shelf.id === shelfId);
  const series = useMemo(() => seriesGroups(books), [books]);
  const activeSeries = series.find((group) => group.key === seriesId);

  const rankedBooks = useMemo(() => {
    const copy = [...books];
    if (tab === 'newest') {
      return copy.sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
    }
    if (tab === 'topRated') {
      return copy.sort((a, b) => (b.read - a.read) || (b.rating - a.rating));
    }
    // "Para você": prioriza em andamento, favoritos e melhor avaliados
    return copy.sort((a, b) => {
      const scoreA = (a.favorite ? 2 : 0) + (a.read > 0 && !a.finishedAt ? 1.5 : 0) + a.rating * 0.4;
      const scoreB = (b.favorite ? 2 : 0) + (b.read > 0 && !b.finishedAt ? 1.5 : 0) + b.rating * 0.4;
      return scoreB - scoreA;
    });
  }, [books, tab]);

  const results = useMemo(() => {
    const saved = shelfPredicate(activeShelf?.filter);
    const matches = (activeSeries?.books ?? rankedBooks).filter((book) => {
      if (!saved(book)) return false;
      if (genreId && normalizeGenre(book.genre) !== genreId) return false;
      return matchesBookQuery(book, query);
    });
    return matches;
  }, [rankedBooks, query, genreId, activeShelf, activeSeries]);

  const featuredItems = useMemo<FeaturedBannerItem[]>(() => {
    if (books.length > 0) {
      // Prioriza livros que já possuem capa real (`thumb`) para o destaque editorial
      const basePool = results.length > 0 ? results : rankedBooks;
      const withCoverFirst = [
        ...basePool.filter((b) => Boolean(b.thumb)),
        ...basePool.filter((b) => !b.thumb),
      ];
      return withCoverFirst.slice(0, 4).map((b) => ({
        book: toVisualBook(b),
        eyebrow:
          tab === 'newest'
            ? 'RECÉM-CHEGADO'
            : tab === 'topRated'
              ? 'MAIS LIDO'
              : 'LEITURA EM DESTAQUE',
        ctaLabel: 'Conhecer livro →',
        onPress: () => nav.navigate('BookDetail', { bookId: b.id }),
      }));
    }
    if (serverCatalog.length > 0) {
      const sortedCatalog =
        tab === 'newest'
          ? [...serverCatalog].sort((a, b) => b.addedAt - a.addedAt)
          : serverCatalog;
      return sortedCatalog.slice(0, 4).map((entry) => {
        const coverSrc = libraryCoverSource(entry);
        const visualBook: VisualBook = {
          id: `srv_${entry.id}`,
          title: entry.title,
          author: entry.author,
          coverUrl: coverSrc?.uri,
          coverHeaders: coverSrc?.headers,
          coverRevision: entry.hasCover ? entry.sha256.slice(0, 8) : 'none',
          genres: entry.genre ? [entry.genre] : ['Ficção'],
          description: entry.description,
        };
        return {
          book: visualBook,
          eyebrow: 'NO CATÁLOGO DO SERVIDOR',
          ctaLabel: 'Ver no catálogo →',
          onPress: () => nav.navigate('ServerLibrary', {}),
        };
      });
    }
    // Sem livros locais nem catálogo conectado: apresenta vitrine editorial levando à Estante
    const rotated =
      tab === 'newest'
        ? [EDITORIAL_SHOWCASE_BOOKS[1], EDITORIAL_SHOWCASE_BOOKS[2], EDITORIAL_SHOWCASE_BOOKS[3], EDITORIAL_SHOWCASE_BOOKS[0]]
        : tab === 'topRated'
          ? [EDITORIAL_SHOWCASE_BOOKS[2], EDITORIAL_SHOWCASE_BOOKS[0], EDITORIAL_SHOWCASE_BOOKS[3], EDITORIAL_SHOWCASE_BOOKS[1]]
          : EDITORIAL_SHOWCASE_BOOKS;

    return rotated.map((entry) => ({
      book: entry.book,
      preset: entry.preset,
      eyebrow: 'LEITURA EM DESTAQUE',
      ctaLabel: 'Conhecer livro →',
      onPress: () => nav.navigate('Tabs', { screen: 'Library' }),
    }));
  }, [books.length, results, rankedBooks, serverCatalog, tab, nav]);

  const hasActiveFilter = Boolean(query.trim() || genreId || activeShelf || activeSeries);

  const selectShelf = (id?: string) => {
    setShelfId(id);
    setGenreId(undefined);
    setGenreLabel(undefined);
    setSeriesId(undefined);
    setQuery('');
  };

  const clearFilters = () => {
    setGenreId(undefined);
    setGenreLabel(undefined);
    setSeriesId(undefined);
    setShelfId(undefined);
    setQuery('');
  };

  const activePillBg = isLight ? VISUAL_TOKENS.colors.ink : VISUAL_TOKENS.colors.cream;
  const activePillFg = isLight ? VISUAL_TOKENS.colors.cream : VISUAL_TOKENS.colors.ink;

  return (
    <Screen tabBar>
      {/* Cabeçalho editorial (referência página 2) */}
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
            Encontre sua próxima leitura
          </Text>
        </View>
        <IconButton
          icon={searchOpen ? 'close' : 'search'}
          label={searchOpen ? 'Fechar busca' : 'Buscar livros na biblioteca'}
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

      {/* Busca expansível (mantém a tela editorial limpa e 100% funcional em 1 toque) */}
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
              placeholder="Título, autor, gênero, série ou tag"
              placeholderTextColor={c.faint}
              accessibilityLabel="Buscar livros"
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

      {/* 1. Banner Editorial em destaque (Skia + 4 presets + Book3D + parallax) */}
      <Reveal i={2} style={{ marginTop: 14 }}>
        <FeaturedBookCarousel items={featuredItems} />
      </Reveal>

      {/* 2. Explore por gênero — 7 lombadas editoriais táteis na prateleira Skia */}
      <Reveal i={3}>
        <GenreShelf
          selectedGenreId={genreId}
          onSelectGenre={(id, label) => {
            haptic.tap();
            setGenreId(id);
            setGenreLabel(label);
          }}
          onSeeAll={clearFilters}
        />
      </Reveal>

      {/* Resultados filtrados (aparecem imediatamente logo abaixo da prateleira quando o usuário toca em um gênero/busca ou quando há livros) */}
      {hasActiveFilter || books.length > 0 ? (
        <View style={{ marginTop: 18 }}>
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
              {activeSeries?.name ?? activeShelf?.name ?? (genreLabel ? genreLabel : query ? 'Resultados' : 'Na sua estante')}
            </Text>
            <Text variant="small" color="dim">
              {results.length} {results.length === 1 ? 'livro' : 'livros'}
            </Text>
          </View>

          {results.length === 0 ? (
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
                {genreLabel
                  ? `Você ainda não tem livros em ${genreLabel} na sua estante.`
                  : activeShelf
                    ? 'Nenhum livro corresponde aos filtros desta prateleira.'
                    : 'Nenhum livro encontrado para esta busca.'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {hasActiveFilter ? <Button label="Limpar filtro" size="sm" onPress={clearFilters} /> : null}
                <Button
                  label="Ir para a Estante"
                  variant="accent"
                  size="sm"
                  onPress={() => nav.navigate('Tabs', { screen: 'Library' })}
                />
              </View>
            </View>
          ) : (
            <FlatList
              horizontal
              data={results}
              keyExtractor={(b) => b.id}
              showsHorizontalScrollIndicator={false}
              initialNumToRender={5}
              windowSize={5}
              contentContainerStyle={{ gap: 14, paddingBottom: 8, paddingHorizontal: 24 }}
              style={{ marginHorizontal: -22 }}
              renderItem={({ item: b, index: k }) => (
                <Animated.View entering={k < 8 ? rise(80 + stagger(k, 35, 6)) : undefined}>
                  <PressableScale
                    pressedScale={0.98}
                    accessibilityLabel={`${b.title}, de ${b.author}`}
                    onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
                    style={{ width: 108 }}
                  >
                    <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={108} />
                    <Text variant="body" weight={700} size={13} style={{ marginTop: 8 }} numberOfLines={1}>
                      {b.title}
                    </Text>
                    <Text variant="small" color="dim" numberOfLines={1}>
                      {activeSeries && volumeOf(b) !== undefined
                        ? `Volume ${volumeOf(b)}`
                        : `${b.author} · ★ ${b.rating.toFixed(1)}`}
                    </Text>
                  </PressableScale>
                </Animated.View>
              )}
            />
          )}
        </View>
      ) : null}

      {/* 3. Coleções curadas (Skia procedural cards — referência página 2) */}
      <Reveal i={4}>
        <CuratedCollectionSection
          collections={lists}
          onOpenCollection={(collectionId) =>
            nav.navigate('Collections', collectionId ? { collectionId } : { mode: 'collections' })
          }
          onSeeAll={() => nav.navigate('Collections', { mode: 'collections' })}
        />
      </Reveal>

      {/* 4. Prateleiras inteligentes (recurso nativo do Lume preservado com tipografia editorial) */}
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

      {/* 5. Séries (preservado integralmente) */}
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
