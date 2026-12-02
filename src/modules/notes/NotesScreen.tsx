import { useMemo, useState } from 'react';
import { Alert, FlatList, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, type RouteProp } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import { useT } from '@/core/i18n';
import { useNav, type RouteMap } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL, removeNote } from '@/domain/actions';
import type { Book, HighlightColor, Note } from '@/domain/types';
import { highlightColors, highlightPalette } from '@/theme/highlights';
import { useTheme } from '@/theme/useTheme';
import { PressableScale } from '@/ui/Pressable';
import { IconButton } from '@/ui/Button';
import { Reveal, Screen } from '@/ui/Screen';
import { TAB_BAR_SPACE } from '@/ui/layout';
import { Text } from '@/ui/Text';
import { rise, stagger } from '@/ui/motion';
import { quoteToShareText } from './markdown';
import { useQuoteImage } from './QuoteImage';
import { useBooks } from '@/domain/books';

declare module '@/core/routes' {
  interface RouteMap {
    Notes: { bookId?: string; noteId?: string } | undefined;
    SearchNote: { bookId: string; noteId: string };
  }
}

const FILTERS = ['notes.filter.all', 'notes.filter.highlights', 'notes.filter.notes'] as const;

export function NotesScreen() {
  const { c, accent } = useTheme();
  const t = useT();
  const route = useRoute<RouteProp<RouteMap, 'Notes'>>();
  const nav = useNav();
  const bookId = route.params?.bookId;
  const noteId = route.params?.noteId;
  const notes = useDocs<Note>(COLL.notes);
  const books = useBooks();
  const [filter, setFilter] = useState(0);
  const [color, setColor] = useState<HighlightColor | null>(null);
  const insets = useSafeAreaInsets();

  const rows = useMemo(
    () =>
      notes
        .filter((n) => (!noteId || n.id === noteId) && (!bookId || n.bookId === bookId) && (filter === 0 || (filter === 1 ? n.kind === 'highlight' : n.kind === 'note')))
        .filter((n) => !color || (n.kind === 'highlight' && n.color === color))
        .sort((a, b) => b.createdAt - a.createdAt),
    [notes, bookId, noteId, filter, color],
  );
  const bookTitle = (id: string) => books.find((b) => b.id === id)?.title ?? t('notes.removedBook');

  const confirmDelete = (n: Note) =>
    Alert.alert(t('notes.deleteTitle'), n.quote, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('notes.delete'), style: 'destructive', onPress: () => void removeNote(n.id) },
    ]);

  const quoteImage = useQuoteImage();

  const share = (n: Note) => {
    const book = books.find((b) => b.id === n.bookId);
    void Share.share({ message: quoteToShareText(n, book) }).catch(() => {});
  };

  const header = (
    <>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {noteId ? <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} /> : null}
        <Text variant="display" size={40} style={{ flex: 1 }}>{t(noteId ? 'notes.singleTitle' : 'notes.title')}</Text>
        <Text variant="small" color="dim">{t('notes.itemCount', { n: rows.length })}</Text>
      </Reveal>
      {bookId ? (
        <Text variant="small" color="accent" weight={700} style={{ marginTop: 6 }}>
          {t('notes.filteringBy', { title: bookTitle(bookId) })}
        </Text>
      ) : null}

      <Reveal i={1} style={{ flexDirection: 'row', gap: 8, marginVertical: 16 }}>
        {FILTERS.map((f, i) => {
          const on = i === filter;
          return (
            <PressableScale
              key={f}
              accessibilityState={{ selected: on }}
              onPress={() => {
                setFilter(i);
                if (i === 2) setColor(null);
              }}
              style={{ paddingHorizontal: 16, height: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? accent : c.surface2 }}
            >
              <Text variant="body" weight={700} size={13} color={on ? c.onAccent : c.text}>{t(f)}</Text>
            </PressableScale>
          );
        })}
      </Reveal>
      {filter !== 2 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {([null, ...highlightColors] as const).map((value) => (
            <PressableScale
              key={value ?? 'all'}
              accessibilityRole="button"
              accessibilityState={{ selected: color === value }}
              onPress={() => setColor(value)}
              style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 22, backgroundColor: color === value ? accent : c.surface2 }}
            >
              <Text variant="small" color={color === value ? c.onAccent : c.text}>
                {value ? t(`notes.color.${value}`) : t('notes.allColors')}
              </Text>
            </PressableScale>
          ))}
        </View>
      ) : null}
    </>
  );

  return (
    <Screen glow="left" scroll={false} contentStyle={{ paddingBottom: 0 }}>
      <FlatList
        data={rows}
        keyExtractor={(n) => n.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text variant="body" color="dim" style={{ marginTop: 20 }}>
            {t(color ? 'notes.emptyColor' : 'notes.empty')}
          </Text>
        }
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={7}
        contentContainerStyle={{ gap: 10, paddingBottom: TAB_BAR_SPACE + insets.bottom }}
        renderItem={({ item: n, index: k }) => (
          <Animated.View entering={k < 8 ? rise(80 + stagger(k, 40, 8)) : undefined}>
            <PressableScale
              pressedScale={0.98}
              onLongPress={() => confirmDelete(n)}
              accessibilityHint={t('notes.deleteHint')}
              style={{ backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, borderRadius: 24, padding: 16 }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="label" color="accent">
                  {n.kind === 'highlight' ? n.color && highlightPalette[n.color] ? t('notes.kind.highlightColor', { color: t(`notes.color.${n.color}`) }) : t('notes.kind.highlight') : t('notes.kind.note')}
                </Text>
                <Text variant="label" color="faint">{t('notes.page', { n: n.page })}</Text>
              </View>
              <Text variant="body" size={17} style={{ marginTop: 8, lineHeight: 25 }}>“{n.quote}”</Text>
              {n.text ? (
                <View style={{ backgroundColor: c.surface3, borderRadius: 10, padding: 10, marginTop: 8 }}>
                  <Text variant="small">{n.text}</Text>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                <Text variant="small" weight={600} color="dim" style={{ flex: 1 }} numberOfLines={1}>{bookTitle(n.bookId)}</Text>
                <PressableScale
                  accessibilityLabel={t('notes.shareImageA11y', { title: bookTitle(n.bookId) })}
                  onPress={() => quoteImage.share(n, books.find((b) => b.id === n.bookId))}
                  style={{ minWidth: 44, height: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text variant="small" weight={700} color="accent">{t('notes.image')}</Text>
                </PressableScale>
                <PressableScale
                  accessibilityLabel={t('notes.shareTextA11y', { title: bookTitle(n.bookId) })}
                  onPress={() => share(n)}
                  style={{ minWidth: 44, height: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text variant="small" weight={700} color="accent">{t('notes.text')}</Text>
                </PressableScale>
              </View>
            </PressableScale>
          </Animated.View>
        )}
      />
      {quoteImage.host}
    </Screen>
  );
}
