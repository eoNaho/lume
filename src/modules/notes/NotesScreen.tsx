import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import type { RouteMap } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL, removeNote } from '@/domain/actions';
import type { Book, Note } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { rise, stagger } from '@/ui/motion';

declare module '@/core/routes' {
  interface RouteMap {
    Notes: { bookId?: string } | undefined;
  }
}

const FILTERS = ['Todas', 'Grifos', 'Notas'] as const;

export function NotesScreen() {
  const { c, accent } = useTheme();
  const route = useRoute<RouteProp<RouteMap, 'Notes'>>();
  const bookId = route.params?.bookId;
  const notes = useDocs<Note>(COLL.notes);
  const books = useDocs<Book>(COLL.books);
  const [filter, setFilter] = useState(0);

  const rows = useMemo(
    () =>
      notes
        .filter((n) => (!bookId || n.bookId === bookId) && (filter === 0 || (filter === 1 ? n.kind === 'highlight' : n.kind === 'note')))
        .sort((a, b) => b.createdAt - a.createdAt),
    [notes, bookId, filter],
  );
  const bookTitle = (id: string) => books.find((b) => b.id === id)?.title ?? 'Livro removido';

  const confirmDelete = (n: Note) =>
    Alert.alert('Apagar anotação?', n.quote, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => void removeNote(n.id) },
    ]);

  return (
    <Screen tabBar glow="left">
      <Reveal style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Text variant="display" size={40}>Minhas notas</Text>
        <Text variant="small" color="dim">{rows.length} {rows.length === 1 ? 'item' : 'itens'}</Text>
      </Reveal>
      {bookId ? (
        <Text variant="small" color="accent" weight={700} style={{ marginTop: 6 }}>
          Filtrando por: {bookTitle(bookId)}
        </Text>
      ) : null}

      <Reveal i={1} style={{ flexDirection: 'row', gap: 8, marginVertical: 16 }}>
        {FILTERS.map((f, i) => {
          const on = i === filter;
          return (
            <PressableScale
              key={f}
              accessibilityState={{ selected: on }}
              onPress={() => setFilter(i)}
              style={{ paddingHorizontal: 16, height: 40, borderRadius: 20, justifyContent: 'center', backgroundColor: on ? accent : c.surface2 }}
            >
              <Text variant="body" weight={700} size={13} color={on ? c.onAccent : c.text}>{f}</Text>
            </PressableScale>
          );
        })}
      </Reveal>

      {rows.length === 0 ? (
        <Text variant="body" color="dim" style={{ marginTop: 20 }}>
          Nada por aqui ainda. Durante a leitura, segure um trecho para grifar.
        </Text>
      ) : (
        <View style={{ gap: 10 }}>
          {rows.map((n, k) => (
            <Animated.View key={n.id} entering={rise(80 + stagger(k, 40, 8))}>
              <PressableScale
                pressedScale={0.98}
                onLongPress={() => confirmDelete(n)}
                accessibilityHint="Segure para apagar"
                style={{ backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, borderRadius: 24, padding: 16 }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text variant="label" color="accent">{n.kind === 'highlight' ? 'Grifo' : 'Nota'}</Text>
                  <Text variant="label" color="faint">Pág. {n.page}</Text>
                </View>
                <Text variant="headline" size={22} style={{ marginTop: 8 }}>“{n.quote}”</Text>
                {n.text ? (
                  <View style={{ backgroundColor: c.surface3, borderRadius: 10, padding: 10, marginTop: 8 }}>
                    <Text variant="small">{n.text}</Text>
                  </View>
                ) : null}
                <Text variant="small" weight={600} color="dim" style={{ marginTop: 10 }}>{bookTitle(n.bookId)}</Text>
              </PressableScale>
            </Animated.View>
          ))}
        </View>
      )}
    </Screen>
  );
}
