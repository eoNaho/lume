import { useMemo, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useLocale, useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { createCollection } from '@/domain/actions';
import { useBooks } from '@/domain/books';
import { deriveAutoCollections } from '@/domain/autoCollections';
import type { Book } from '@/domain/types';
import { Button } from '@/ui/Button';
import { PromptSheet } from '@/ui/PromptSheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

export function NewCollection({ books, initial = '', onClose, onDone }: {
  books: Book[]; initial?: string; onClose: () => void; onDone?: () => void;
}) {
  const t = useT();
  const nav = useNav();
  const saving = useRef(false);
  return <PromptSheet open initial={initial.slice(0, 40)} title={t('collections.newCollection')}
    message={t('library.group.count', { n: books.length })}
    placeholder={t('collections.namePlaceholder')} confirmLabel={t('collections.create')}
    onClose={() => { if (!saving.current) onClose(); }}
    onSubmit={name => {
      if (saving.current) return;
      saving.current = true;
      void createCollection(name, books.map(b => b.id)).then(created => {
        onClose();
        onDone?.();
        nav.navigate('Collections', { collectionId: created.id });
      }).catch(() => {
        saving.current = false;
        onClose();
        toast.show(t('collections.saveFailed'));
      });
    }} />;
}

export function CollectionList() {
  const t = useT();
  const nav = useNav();
  const books = useBooks();
  const locale = useLocale();
  const [preview, setPreview] = useState<string>();
  const [creating, setCreating] = useState(false);
  const groups = useMemo(() => deriveAutoCollections(books, {
    series: true, author: true, genre: true, tag: true, format: false, language: false, year: false,
  }, locale).filter(g => g.bookIds.length > 1), [books, locale]);
  const group = groups.find(g => g.id === preview);
  const byId = useMemo(() => new Map(books.map(b => [b.id, b])), [books]);
  const members = group?.bookIds.map(id => byId.get(id)).filter((b): b is Book => !!b) ?? [];
  return <>
    {group ? <>
      <Button label={t('collections.allCollectionsBack')} variant="ghost" onPress={() => setPreview(undefined)} />
      <Text variant="title">{group.name}</Text>
      <FlatList data={members} keyExtractor={b => b.id} renderItem={({ item }) =>
        <Text style={{ paddingVertical: 8 }}>{item.title} · {item.author}</Text>} />
      <Button label={t('collections.auto.saveAs')} variant="accent" onPress={() => setCreating(true)} />
    </> : <FlatList data={groups} keyExtractor={g => g.id} contentContainerStyle={{ gap: 10 }}
      ListHeaderComponent={<View style={{ gap: 10 }}>
        <Button label={t('collections.newCollection')} icon="plus" variant="accent" onPress={() => setCreating(true)} />
        <Button label={t('collections.allCollections')} onPress={() => nav.navigate('Collections', { mode: 'collections' })} />
        <Text variant="title">{t('organizer.suggestions')}</Text>
        <Text variant="small" color="dim">{t('organizer.previewHint')}</Text>
      </View>}
      ListEmptyComponent={<Text color="dim">{t('organizer.noGroups')}</Text>}
      renderItem={({ item }) => <Button label={[t(`collections.auto.kind.${item.kind}`), item.name, t('library.group.count', { n: item.bookIds.length })].join(' · ')}
        onPress={() => setPreview(item.id)} />} />}
    {creating ? <NewCollection books={members} initial={group?.name} onClose={() => setCreating(false)} /> : null}
  </>;
}
