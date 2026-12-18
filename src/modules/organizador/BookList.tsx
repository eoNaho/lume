import { useEffect, useMemo, useState } from 'react';
import { FlatList, TextInput, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { events } from '@/core/events';
import { fileInventory } from '@/data/server/files';
import { Slot } from '@/core/Slot';
import { useLocale, useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useBooks } from '@/domain/books';
import { bookQueryPredicate } from '@/domain/shelves';
import { isPlaceholderGenre } from '@/domain/libraryShelves';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { NewCollection } from './CollectionList';

export function BookList({ pending }: { pending: boolean }) {
  const books = useBooks();
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const { c, accent } = useTheme();
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState(new Set<string>());
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const selected = books.filter(book => selection.has(book.id));
  const focused = useIsFocused();
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const off = events.on('book:file-changed', () => refresh(v => v + 1));
    return () => { off(); };
  }, [pending]);
  const missing = useMemo(() => {
    const ids = new Set<string>();
    if (pending && focused) for (const book of books) {
      try { if (fileInventory(book).missing) ids.add(book.id); }
      catch { ids.add(book.id); }
    }
    return ids;
  }, [books, pending, focused, revision]);
  const rows = useMemo(() => {
    const match = bookQueryPredicate(query);
    return books.filter(match).map(book => {
      const issues = [];
      if (pending) {
        if (!book.thumb) issues.push(t('organizer.cover'));
        if (!book.author.trim()) issues.push(t('library.sort.author'));
        if (isPlaceholderGenre(book.genre)) issues.push(t('bookManage.field.genre'));
        if (missing.has(book.id)) issues.push(t('organizer.file'));
      }
      return { book, issues };
    }).filter(row => !pending || row.issues.length)
      .sort((a, b) => a.book.title.localeCompare(b.book.title, locale));
  }, [books, query, pending, locale, t, missing]);
  const clear = () => { setEditing(false); setSelection(new Set()); };
  return <>
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      <TextInput value={query} onChangeText={setQuery} placeholder={t('library.searchPlaceholder')}
        accessibilityLabel={t('library.searchPlaceholder')} placeholderTextColor={c.faint}
        style={{ flex: 1, minHeight: 46, paddingHorizontal: 14, borderRadius: 16, backgroundColor: c.surface2, color: c.text }} />
      {query ? <IconButton icon="close" label={t('search.clear')} onPress={() => setQuery('')} /> : null}
    </View>
    <FlatList data={rows} keyExtractor={row => row.book.id} extraData={selection} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={rows.length ? <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <Text variant="small" color="dim" style={{ flexGrow: 1 }}>{t('library.group.count', { n: rows.length })}</Text>
        <Button size="sm" label={t('library.selection.selectVisible')} onPress={() => setSelection(new Set(rows.map(r => r.book.id)))} />
      </View> : undefined}
      ListEmptyComponent={<Text color="dim">{t(query ? 'library.noResults' : pending ? 'organizer.noPending' : 'library.emptyHint')}</Text>}
      renderItem={({ item: { book, issues } }) => {
        const checked = selection.has(book.id);
        return <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border }}>
          <PressableScale accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={book.title}
            onPress={() => setSelection(prev => {
              const next = new Set(prev);
              if (next.has(book.id)) next.delete(book.id); else next.add(book.id);
              return next;
            })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12 }}>
            <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 1, borderColor: checked ? accent : c.dim, backgroundColor: checked ? accent : c.bg }}>
              {checked ? <Text align="center" color={c.onAccent}>✓</Text> : null}
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text weight={700} numberOfLines={2}>{book.title}</Text>
              <Text variant="caption" color="dim" numberOfLines={2}>{[book.author, book.format.toUpperCase()].filter(Boolean).join(' · ')}</Text>
              {issues.length ? <Text variant="small" color="accent">{t('organizer.missing', { fields: issues.join(', ') })}</Text> : null}
            </View>
          </PressableScale>
          <Button size="sm" label={t(pending ? 'organizer.reviewBook' : 'common.edit')} onPress={() => pending
            ? nav.navigate('BookDetail', { bookId: book.id }) : nav.navigate('BookOptions', { bookId: book.id })} />
        </View>;
      }} />
    {selected.length ? <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1 }} accessibilityLiveRegion="polite">{t('library.selection.count', { n: selected.length })}</Text>
        <IconButton icon="close" label={t('library.selection.clear')} onPress={clear} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button style={{ flex: 1 }} label={t('library.selection.edit')} variant="accent" onPress={() => setEditing(true)} />
        <Button style={{ flex: 1 }} label={t('collections.newCollection')} onPress={() => setCreating(true)} />
      </View>
    </View> : null}
    {editing && selected.length ? <Slot name="organizer.batch" props={{ selected, onClose: () => setEditing(false), onDone: clear }} /> : null}
    {creating ? <NewCollection books={selected} onClose={() => setCreating(false)} onDone={clear} /> : null}
  </>;
}
