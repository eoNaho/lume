import { useMemo, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Slot } from '@/core/Slot';
import { useT } from '@/core/i18n';
import { useNav, type RouteMap } from '@/core/routes';
import { useBooks } from '@/domain/books';
import { findReviewDuplicates } from '@/domain/libraryReview';
import { Button, IconButton } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { ChoiceChip } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { BookList } from './BookList';
import { CollectionList } from './CollectionList';

declare module '@/core/routes' {
  interface RouteMap {
    Organizer: { section: 'duplicates' } | undefined;
  }
}

const sections = ['books', 'collections', 'duplicates', 'pending', 'storage'] as const;

export function OrganizerScreen() {
  const t = useT();
  const nav = useNav();
  const params = useRoute<RouteProp<RouteMap, 'Organizer'>>().params;
  const [section, setSection] = useState<typeof sections[number]>(params?.section ?? 'books');
  return (
    <Screen scroll={false} contentStyle={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="title" style={{ flex: 1 }}>{t('organizer.title')}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {sections.map(id => <ChoiceChip key={id} label={t(`organizer.${id}`)} selected={section === id} onPress={() => setSection(id)} />)}
      </View>
      {section === 'storage' ? <ScrollView contentContainerStyle={{ gap: 12 }}><Slot name="organizer.storage" /></ScrollView>
        : section === 'duplicates' ? <DuplicateList />
        : section === 'collections' ? <CollectionList />
        : <BookList key={section} pending={section === 'pending'} />}
    </Screen>
  );
}

function DuplicateList() {
  const books = useBooks();
  const nav = useNav();
  const t = useT();
  const pairs = useMemo(() => findReviewDuplicates(books), [books]);
  const [removing, setRemoving] = useState<string>();
  const selected = books.find(book => book.id === removing);
  const close = () => setRemoving(undefined);
  return <><FlatList data={pairs} keyExtractor={pair => JSON.stringify([pair.first.id, pair.second.id])}
    ListEmptyComponent={<Text color="dim">{t('organizer.noDuplicates')}</Text>}
    ListHeaderComponent={pairs.length ? <Text variant="small" color="dim">{t('organizer.compare')}</Text> : undefined}
    renderItem={({ item: { first, second, reason } }) => (
      <View style={{ gap: 10, paddingVertical: 14 }}>
        <Text variant="label" color="accent">{t(`organizer.reason.${reason}`)}</Text>
        {[first, second].map(book => (
          <View key={book.id} style={{ gap: 4 }}>
            <Text weight={700}>{book.title}</Text>
            <Text variant="small" color="dim">{[book.author, book.format.toUpperCase(), book.isbn, book.uri].filter(Boolean).join(' · ')}</Text>
            <Text variant="small">{t('organizer.bookInfo', { pages: book.pages, read: book.read })}</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button size="sm" label={t('organizer.reviewBook')} onPress={() => nav.navigate('BookDetail', { bookId: book.id })} />
              <Button size="sm" variant="ghost" label={t('organizer.removeCopy')} onPress={() => setRemoving(book.id)} />
            </View>
          </View>
        ))}
      </View>
    )} />
    {selected ? <Slot name="organizer.batch" props={{ selected: [selected], removeCopy: true, onClose: close, onDone: close }} /> : null}
  </>;
}

export function OrganizerEntry() {
  const t = useT();
  const nav = useNav();
  return <Button size="sm" label={t('organizer.open')} icon="sliders" onPress={() => nav.navigate('Organizer')} />;
}
