import { View } from 'react-native';
import { useMemo } from 'react';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useBooks } from '@/domain/books';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Screen, Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { findReviewDuplicates } from '@/domain/libraryReview';

declare module '@/core/routes' {
  interface RouteMap {
    Organizer: undefined;
  }
}

/** Ponto único para manter a biblioteca em ordem. */
export function OrganizerScreen() {
  const t = useT();
  const nav = useNav();
  const books = useBooks();
  const { c } = useTheme();
  const duplicates = useMemo(() => findReviewDuplicates(books), [books]);
  const card = { padding: 16, borderRadius: 20, backgroundColor: c.surface2, gap: 8 };

  return (
    <Screen glow="right" contentStyle={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} />
        <View style={{ flex: 1 }}>
          <Text variant="title">{t('organizer.title')}</Text>
          <Text variant="small" color="dim">{t('organizer.subtitle', { n: books.length })}</Text>
        </View>
      </View>

      <Reveal style={card}>
        <Text variant="title">{t('organizer.books.title')}</Text>
        <Text variant="small" color="dim">{t('organizer.books.hint')}</Text>
        <Button label={t('organizer.books.action')} onPress={() => nav.navigate('Library')} />
      </Reveal>

      <Reveal i={1} style={card}>
        <Text variant="title">{t('organizer.collections.title')}</Text>
        <Text variant="small" color="dim">{t('organizer.collections.hint')}</Text>
        <Button label={t('organizer.collections.action')} onPress={() => nav.navigate('Collections', { mode: 'collections' })} />
      </Reveal>

      <Reveal i={2} style={card}>
        <Text variant="title">{t('organizer.duplicates.title', { n: duplicates.length })}</Text>
        <Text variant="small" color="dim">{t('organizer.duplicates.hint')}</Text>
        {duplicates.map(({ first, second, reason }) => (
          <View key={`${first.id}:${second.id}`} style={{ gap: 8, paddingVertical: 10, borderTopWidth: 1, borderColor: c.border }}>
            <Text variant="small" color="dim">{t(`organizer.reason.${reason}`)}</Text>
            {[first, second].map((book) => (
              <View key={book.id} style={{ gap: 4 }}>
                <Text variant="body" weight={700} numberOfLines={2}>{book.title}</Text>
                <Text variant="small" color="dim" numberOfLines={2}>{book.author} · {book.format.toUpperCase()}{book.isbn ? ` · ISBN ${book.isbn}` : ''}</Text>
                <Text variant="small" color="dim">{t('organizer.bookInfo', { pages: book.pages, read: book.read })}{book.uri ? ` · ${book.uri}` : ''}</Text>
                <Button label={t('organizer.reviewBook')} variant="ghost" onPress={() => nav.navigate('BookDetail', { bookId: book.id })} />
              </View>
            ))}
          </View>
        ))}
        <Button label={t('organizer.diagnostics')} variant="surface" onPress={() => nav.navigate('LibraryDiagnostics')} />
      </Reveal>
    </Screen>
  );
}

export function OrganizerEntry() {
  const t = useT();
  const nav = useNav();
  return <Button label={t('organizer.open')} variant="surface" onPress={() => nav.navigate('Organizer')} />;
}
