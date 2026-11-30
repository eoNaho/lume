import { useMemo, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Slot } from '@/core/Slot';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { statusOf, type Book } from '@/domain/types';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { Screen, Reveal } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { PressableScale } from '@/ui/Pressable';
import { drop, growX, stagger } from '@/ui/motion';

const COVER_W = 74;
const SORTS = ['Recentes', 'Título', 'Autor'] as const;
const FILTERS = ['Todos', 'Lendo', 'Quero ler', 'Lidos', 'Favoritos'] as const;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });

export function LibraryScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const books = useDocs<Book>(COLL.books);

  const [sort, setSort] = useState(0);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(0);

  const shelves = useMemo(() => {
    const q = plain(query.trim());
    const visible = books.filter((b) => {
      if (filter === 1 && statusOf(b) !== 'reading') return false;
      if (filter === 2 && statusOf(b) !== 'unread') return false;
      if (filter === 3 && statusOf(b) !== 'finished') return false;
      if (filter === 4 && !b.favorite) return false;
      return !q || plain(`${b.title} ${b.author} ${b.genre} ${b.series ?? ''} ${(b.tags ?? []).join(' ')}`).includes(q);
    });
    const sorted = visible.sort(
      sort === 1 ? (a, b) => byText(a.title, b.title)
      : sort === 2 ? (a, b) => byText(a.author, b.author)
      : (a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt),
    );
    const map = new Map<string, Book[]>();
    for (const b of sorted) {
      const list = map.get(b.genre);
      if (list) list.push(b);
      else map.set(b.genre, [b]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => byText(a, b));
  }, [books, sort, query, filter]);

  const ledge = [accent, c.surface3, '#D9CFC0', '#2A1416'];

  return (
    <Screen tabBar glow="right">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="small" color="dim" weight={600} style={{ flex: 1, marginRight: 8 }}>
          Minha estante · {books.length} livros
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Slot name="library.actions" />
          <IconButton icon="shelf" label="Abrir coleções" onPress={() => nav.navigate('Collections', { mode: 'collections' })} />
        </View>
      </View>

      <Reveal>
        <Text variant="display" size={56} align="center" style={{ letterSpacing: 1, lineHeight: 60 }}>
          LIVROS
        </Text>
      </Reveal>

      {books.length > 1 ? (
        <Reveal i={1} style={{ alignItems: 'center', marginTop: 14 }}>
          <Segmented options={[...SORTS]} index={sort} onChange={setSort} width={264} />
        </Reveal>
      ) : null}

      {books.length > 1 ? (
        <Reveal i={2} style={{ marginTop: 14, gap: 10 }}>
          <View style={{ height: 48, borderRadius: 24, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
            <Icon name="search" size={19} color={c.dim} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar na estante"
              placeholderTextColor={c.faint}
              accessibilityLabel="Buscar na estante"
              returnKeyType="search"
              style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 14 }}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {FILTERS.map((f, i) => {
              const on = i === filter;
              return (
                <PressableScale
                  key={f}
                  onPress={() => setFilter(i)}
                  accessibilityState={{ selected: on }}
                  style={{ paddingHorizontal: 16, height: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? accent : c.surface2 }}
                >
                  <Text variant="body" weight={700} size={13} color={on ? c.onAccent : c.text}>{f}</Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </Reveal>
      ) : null}

      {books.length > 0 && shelves.length === 0 ? (
        <Text variant="body" color="dim" align="center" style={{ marginTop: 40 }}>Nenhum livro com esse filtro.</Text>
      ) : null}

      {books.length === 0 ? (
        <Text variant="body" color="dim" align="center" style={{ marginTop: 40 }}>
          Sua estante está vazia. Importe um EPUB, PDF, CBZ ou TXT pelo botão no topo.
        </Text>
      ) : null}

      {shelves.length ? (
        <Text variant="caption" color="dim" align="center" style={{ marginTop: 14 }}>Segure um livro para gerenciar.</Text>
      ) : null}

      {shelves.map(([genre, list], si) => (
        <View key={genre} style={{ marginTop: 18 }}>
          <Reveal i={si} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text variant="body" weight={700}>{genre}</Text>
            <Text variant="small" color="dim">{list.length} {list.length === 1 ? 'livro' : 'livros'}</Text>
          </Reveal>
          <View style={{ height: 150 }}>
            <Animated.View
              entering={growX(stagger(si, 80, 4))}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: 46,
                borderRadius: 10,
                backgroundColor: ledge[si % ledge.length],
                transformOrigin: 'left',
              }}
            />
            <FlatList
              horizontal
              data={list}
              keyExtractor={(b) => b.id}
              showsHorizontalScrollIndicator={false}
              initialNumToRender={8}
              windowSize={5}
              style={{ position: 'absolute', left: 0, right: 0, bottom: 16, height: 120 }}
              contentContainerStyle={{ gap: 10, paddingHorizontal: 4, alignItems: 'flex-end' }}
              renderItem={({ item: b, index: k }) => (
                <Animated.View entering={k < 10 ? drop(120 + stagger(si, 80, 4) + stagger(k, 40, 8)) : undefined}>
                  <PressableScale
                    pressedScale={0.94}
                    accessibilityLabel={`${b.title}, de ${b.author}`}
                    accessibilityActions={[{ name: 'manage', label: 'Gerenciar livro' }]}
                    onAccessibilityAction={(e) => {
                      if (e.nativeEvent.actionName === 'manage') nav.navigate('BookOptions', { bookId: b.id });
                    }}
                    onLongPress={() => nav.navigate('BookOptions', { bookId: b.id })}
                    onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
                  >
                    <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={COVER_W} />
                  </PressableScale>
                </Animated.View>
              )}
            />
          </View>
        </View>
      ))}
    </Screen>
  );
}
