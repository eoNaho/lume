import { useMemo, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { collectionPath } from '@/domain/collections';
import { matchesBookQuery, shelfPredicate } from '@/domain/shelves';
import { seriesGroups, volumeOf } from '@/domain/series';
import type { Book, Collection, SmartShelf } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Cover } from '@/ui/Cover';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { rise, stagger } from '@/ui/motion';
import { Button } from '@/ui/Button';
import { SmartShelfEditor } from './SmartShelfEditor';

export function ExploreScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const books = useDocs<Book>(COLL.books);
  const lists = useDocs<Collection>(COLL.collections);
  const savedShelves = useDocs<SmartShelf>(COLL.shelves);
  const collectionsById = useMemo(() => new Map(lists.map((collection) => [collection.id, collection])), [lists]);
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState<string>();
  const [seriesId, setSeriesId] = useState<string>();
  const [shelfId, setShelfId] = useState<string>();
  const [editor, setEditor] = useState<{ shelf?: SmartShelf } | null>(null);
  const activeShelf = savedShelves.find((shelf) => shelf.id === shelfId);
  const series = useMemo(() => seriesGroups(books), [books]);
  const activeSeries = series.find((group) => group.key === seriesId);

  const genres = useMemo(() => [undefined, ...new Set(books.map((book) => book.genre).filter(Boolean))], [books]);
  const results = useMemo(() => {
    const saved = shelfPredicate(activeShelf?.filter);
    const currentGenre = shelfPredicate({ genre });
    const matches = (activeSeries?.books ?? books).filter((book) => saved(book) && currentGenre(book) && matchesBookQuery(book, query));
    return activeSeries ? matches : matches.sort((a, b) => b.rating - a.rating);
  }, [books, query, genre, activeShelf, activeSeries]);
  const selectShelf = (id?: string) => {
    setShelfId(id);
    setGenre(undefined);
    setSeriesId(undefined);
    setQuery('');
  };

  return (
    <Screen tabBar>
      <Reveal>
        <Text variant="display">Explorar</Text>
      </Reveal>

      <Reveal i={1} style={{ marginTop: 16 }}>
        <View
          style={{ height: 52, borderRadius: 26, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 }}
        >
          <Icon name="search" size={20} color={c.dim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Título, autor, gênero, série ou tag"
            placeholderTextColor={c.faint}
            accessibilityLabel="Buscar livros"
            returnKeyType="search"
            style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 14 }}
          />
        </View>
      </Reveal>

      <Reveal i={2}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 16 }}>
          {genres.map((g) => {
            const on = g === genre;
            return (
              <PressableScale
                key={g === undefined ? 'all' : `genre:${g}`}
                onPress={() => setGenre(g)}
                accessibilityState={{ selected: on }}
                style={{ paddingHorizontal: 16, minHeight: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? accent : c.surface2 }}
              >
                <Text variant="body" weight={700} size={13} color={on ? c.onAccent : c.text}>{g ?? 'Todos'}</Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      </Reveal>

      <View style={{ gap: 8, marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text variant="title">Prateleiras inteligentes</Text>
          <Button label="Nova prateleira" icon="plus" onPress={() => setEditor({})} />
        </View>
        {savedShelves.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[undefined, ...savedShelves].map((shelf) => {
              const selected = shelf?.id === activeShelf?.id;
              return (
                <PressableScale key={shelf?.id ?? 'all-shelves'} accessibilityRole="button" accessibilityState={{ selected }}
                  onPress={() => selectShelf(shelf?.id)}
                  style={{ minHeight: 44, maxWidth: 225, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: selected ? accent : c.surface2 }}>
                  <Text variant="small" weight={700} color={selected ? c.onAccent : c.text} numberOfLines={1}>{shelf?.name ?? 'Sem prateleira'}</Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        ) : <Text variant="small" color="dim">Salve um filtro para reunir livros automaticamente.</Text>}
        {activeShelf ? <Button label="Editar prateleira" variant="ghost" style={{ alignSelf: 'flex-start' }} onPress={() => setEditor({ shelf: activeShelf })} /> : null}
      </View>

      {series.length ? (
        <View style={{ gap: 8, marginBottom: 16 }}>
          <Text variant="title">Séries</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[undefined, ...series].map((group) => {
              const selected = group?.key === activeSeries?.key;
              return (
                <PressableScale key={group ? `series:${group.key}` : 'all-series'} accessibilityRole="button" accessibilityState={{ selected }}
                  onPress={() => setSeriesId(group?.key)}
                  style={{ minHeight: 44, maxWidth: 225, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: selected ? accent : c.surface2 }}>
                  <Text variant="small" weight={700} color={selected ? c.onAccent : c.text} numberOfLines={1}>
                    {group?.name ?? 'Todas'}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <Reveal i={3} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
        <Text variant="title" style={{ flex: 1, marginRight: 12 }}>{activeSeries?.name ?? activeShelf?.name ?? (query || genre ? 'Resultados' : 'Em alta')}</Text>
        <Text variant="small" color="dim">{results.length} {results.length === 1 ? 'livro' : 'livros'}</Text>
      </Reveal>

      {results.length === 0 ? (
        <Text variant="body" color="dim" style={{ marginVertical: 24 }}>
          {activeShelf ? 'Nenhum livro corresponde aos filtros desta prateleira.' : 'Nenhum livro encontrado.'}
        </Text>
      ) : (
        <FlatList
          horizontal
          data={results}
          keyExtractor={(b) => b.id}
          showsHorizontalScrollIndicator={false}
          initialNumToRender={5}
          windowSize={5}
          contentContainerStyle={{ gap: 14, paddingBottom: 10, paddingHorizontal: 30 }}
          style={{ marginHorizontal: -22 }}
          renderItem={({ item: b, index: k }) => (
            <Animated.View entering={k < 8 ? rise(120 + stagger(k, 40, 8)) : undefined}>
              <PressableScale
                accessibilityLabel={`${b.title}, de ${b.author}`}
                onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
                style={{ width: 112 }}
              >
                <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={112} />
                <Text variant="body" weight={700} size={13} numberOfLines={1} style={{ marginTop: 10 }}>{b.title}</Text>
                  <Text variant="small" color="dim" numberOfLines={1}>
                    {activeSeries && volumeOf(b) !== undefined ? `Volume ${volumeOf(b)}` : `${b.author} · ★ ${b.rating.toFixed(1)}`}
                  </Text>
              </PressableScale>
            </Animated.View>
          )}
        />
      )}

      {lists.length > 0 ? (
        <>
          <Reveal i={5} style={{ marginTop: 18, marginBottom: 12 }}>
            <Text variant="title">Listas para você</Text>
          </Reveal>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {lists.map((l, k) => {
              const folder = collectionPath(collectionsById, l.id).at(-2)?.name;
              return (
                <Animated.View key={l.id} entering={rise(200 + stagger(k, 40, 6))} style={{ width: '48.5%' }}>
                  <PressableScale
                    accessibilityLabel={`${folder ? `${folder}, ` : ''}${l.name}, ${l.bookIds.length} livros`}
                    onPress={() => nav.navigate('Collections', { collectionId: l.id })}
                    style={{ height: 110, borderRadius: 22, padding: 14, justifyContent: 'space-between', backgroundColor: l.color }}
                  >
                    <Text variant="headline" size={22} color={l.onColor} numberOfLines={2}>{l.name}</Text>
                    <Text variant="caption" weight={600} color={l.onColor} numberOfLines={1} style={{ opacity: 0.8 }}>
                      {folder ? `${folder} · ` : ''}{l.bookIds.length} livros
                    </Text>
                  </PressableScale>
                </Animated.View>
              );
            })}
          </View>
        </>
      ) : null}
      {editor ? (
        <SmartShelfEditor shelf={editor.shelf} books={books} onClose={() => setEditor(null)}
          onSaved={(shelf) => { selectShelf(shelf.id); setEditor(null); }}
          onDeleted={() => { selectShelf(); setEditor(null); }} />
      ) : null}
    </Screen>
  );
}
