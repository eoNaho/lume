import { useMemo } from 'react';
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
import { Text } from '@/ui/Text';
import { PressableScale } from '@/ui/Pressable';
import { drop, growX } from '@/ui/motion';

const COVER_W = 74;

export function LibraryScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const books = useDocs<Book>(COLL.books);

  const shelves = useMemo(() => {
    const map = new Map<string, Book[]>();
    for (const b of books) map.set(b.genre, [...(map.get(b.genre) ?? []), b]);
    return Array.from(map.entries());
  }, [books]);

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

      {shelves.map(([genre, list], si) => (
        <View key={genre} style={{ marginTop: 18 }}>
          <Reveal i={si} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text variant="body" weight={700}>{genre}</Text>
            <Text variant="small" color="dim">{list.length} {list.length === 1 ? 'livro' : 'livros'}</Text>
          </Reveal>
          <View style={{ height: 150 }}>
            <Animated.View
              entering={growX(si * 120)}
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
                <Animated.View key={b.id} entering={drop(250 + si * 120 + k * 70)}>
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
