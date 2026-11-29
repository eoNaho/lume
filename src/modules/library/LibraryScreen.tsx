import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Slot } from '@/core/Slot';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import type { Book } from '@/domain/types';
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
const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });

export function LibraryScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const books = useDocs<Book>(COLL.books);

  const [sort, setSort] = useState(0);

  const shelves = useMemo(() => {
    const sorted = [...books].sort(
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
  }, [books, sort]);

  const ledge = [accent, c.surface3, '#D9CFC0', '#2A1416'];

  return (
    <Screen tabBar glow="right">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }} />
        <Text variant="small" color="dim" weight={600}>
          Minha estante · {books.length} livros
        </Text>
        <View style={{ flex: 1, flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
          <Slot name="library.actions" />
          <IconButton icon="shelf" label="Abrir coleções" onPress={() => nav.navigate('Collections', {})} />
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

      {books.length === 0 ? (
        <Text variant="body" color="dim" align="center" style={{ marginTop: 40 }}>
          Sua estante está vazia. Importe um EPUB, PDF ou CBZ pelo botão no topo.
        </Text>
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
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ position: 'absolute', left: 0, right: 0, bottom: 16, height: 120 }}
              contentContainerStyle={{ gap: 10, paddingHorizontal: 4, alignItems: 'flex-end' }}
            >
              {list.map((b, k) => (
                <Animated.View key={b.id} entering={drop(120 + stagger(si, 80, 4) + stagger(k, 40, 8))}>
                  <PressableScale
                    pressedScale={0.94}
                    accessibilityLabel={`${b.title}, de ${b.author}`}
                    onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
                  >
                    <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={COVER_W} />
                  </PressableScale>
                </Animated.View>
              ))}
            </ScrollView>
          </View>
        </View>
      ))}
    </Screen>
  );
}
