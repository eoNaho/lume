import { useEffect, useMemo, useState } from 'react';
import { SectionList, TextInput, View } from 'react-native';
import { useNav } from '@/core/routes';
import { useLocale, useT } from '@/core/i18n';
import { snippetMark, supportsLibrarySearch, type SearchHit } from '@/data/books/librarySearch';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { bookQueryPredicate } from '@/domain/shelves';
import type { Book, Note, VocabWord } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { findLibraryText, scheduleSearchIndex, useSearchIndex } from './indexer';
import { useBooks } from '@/domain/books';

declare module '@/core/routes' {
  interface RouteMap {
    Search: undefined;
  }
}

type Result =
  | { kind: 'book'; key: string; book: Book }
  | { kind: 'passage'; key: string; hit: SearchHit; format: Book['format'] }
  | { kind: 'note'; key: string; note: Note; bookTitle?: string }
  | { kind: 'word'; key: string; word: VocabWord };

const searchableText = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function SearchButton() {
  const t = useT();
  const nav = useNav();
  return <IconButton icon="search" label={t('search.title')} onPress={() => nav.navigate('Search')} />;
}

export function SearchIndexDiagnostics() {
  const t = useT();
  const locale = useLocale();
  const { done, total, skipped, checkedAt, stale, running, error } = useSearchIndex();
  return <>
    <Text variant="title">{t('search.indexTitle')}</Text>
    <Text variant="small" color="dim" accessibilityLiveRegion="polite">
      {error ? t('search.indexError')
        : running ? t('search.indexing', { done, total })
        : stale ? t('search.indexStale')
        : checkedAt ? t('search.indexChecked', { done: done - skipped, total, date: new Date(checkedAt).toLocaleString(locale) })
        : t('search.indexUnchecked')}
    </Text>
    {skipped > 0 ? <Text variant="small" color="dim">{t('search.skipped', { n: skipped })}</Text> : null}
    <Button label={t('search.reindex')} onPress={running ? undefined : () => scheduleSearchIndex('all')} />
  </>;
}

export function SearchScreen() {
  const t = useT();
  const { c } = useTheme();
  const nav = useNav();
  const books = useBooks();
  const notes = useDocs<Note>(COLL.notes);
  const words = useDocs<VocabWord>(COLL.vocabulary);
  const { done, total, running, skipped, revision, error } = useSearchIndex();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ query: string; hits: SearchHit[]; error?: boolean }>();
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      void findLibraryText(term).then((hits) => {
        if (active) setResults({ query: term, hits });
      }).catch(() => {
        if (active) setResults({ query: term, hits: [], error: true });
      });
    }, 150);
    return () => { active = false; clearTimeout(timer); };
  }, [term, revision]);

  const sections = useMemo(() => {
    const known = new Map(books.map((book) => [book.id, book]));
    const groups = new Map<string, { key: string; title: string; data: Result[] }>();
    const seen = new Set<string>();
    if (term.length < 2) return [];
    const query = searchableText(term);
    const matches = (...fields: (string | undefined)[]) => fields.some((field) => field && searchableText(field).includes(query));
    const matchesBook = bookQueryPredicate(term);
    const matchingBooks: Result[] = books.filter(matchesBook).slice(0, 30)
      .map((book) => ({ kind: 'book', key: book.id, book }));
    const matchingNotes: Result[] = notes.filter((note) => matches(note.quote, note.text)).slice(0, 50)
      .map((note) => ({ kind: 'note', key: note.id, note, bookTitle: known.get(note.bookId)?.title }));
    const matchingWords: Result[] = words.filter((word) => matches(word.word, word.definition, word.context)).slice(0, 50)
      .map((word) => ({ kind: 'word', key: word.id, word }));
    if (matchingBooks.length) groups.set('books', { key: 'books', title: t('search.section.books'), data: matchingBooks });
    if (matchingNotes.length) groups.set('notes', { key: 'notes', title: t('search.section.notes'), data: matchingNotes });
    if (matchingWords.length) groups.set('vocabulary', { key: 'vocabulary', title: t('search.section.vocabulary'), data: matchingWords });
    for (const hit of results?.query === term ? results.hits : []) {
      const book = known.get(hit.bookId);
      if (!book || !supportsLibrarySearch(book.format)) continue;
      const key = `${hit.bookId}:${hit.chapter}:${hit.matchOffset}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const sectionKey = `book:${book.id}`;
      const group = groups.get(sectionKey) ?? { key: sectionKey, title: book.title, data: [] };
      group.data.push({ kind: 'passage', key, hit, format: book.format });
      groups.set(sectionKey, group);
    }
    return [...groups.values()];
  }, [books, notes, words, results, term, t]);

  const empty = term.length < 2 ? t('search.empty.query')
    : results?.query !== term ? t('search.empty.searching')
    : results.error ? t('search.empty.indexError')
    : running ? t('search.empty.running')
    : total === 0 || done === skipped ? t('search.empty.noBooks')
    : t('search.empty.none');

  return (
    <Screen scroll={false} glow="right">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} />
          <Text variant="title">{t('search.title')}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 8, borderRadius: 16, backgroundColor: c.surface2 }}>
          <TextInput
            accessibilityRole="search"
            accessibilityLabel={t('search.inputLabel')}
            placeholder={t('search.placeholder')}
            placeholderTextColor={c.faint}
            value={query}
            onChangeText={setQuery}
            maxLength={120}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={{ flex: 1, minHeight: 44, paddingHorizontal: 8, color: c.text, fontSize: 16 }}
          />
          {query ? <IconButton icon="close" tone="ghost" size={44} label={t('search.clear')} onPress={() => setQuery('')} /> : null}
        </View>
        <Text variant="small" color="dim" accessibilityLiveRegion="polite">
          {error ? t('search.updateError') : running ? t('search.indexingShort', { done, total })
            : t('search.indexReady', { done: Math.max(0, done - skipped), total, skipped })}
        </Text>
        {skipped > 0 ? <Text variant="small" color="dim">{t('search.pdfHint')}</Text> : null}
        {!running && (error || skipped > 0 || total === 0) ? (
          <Button label={t('search.indexNow')} style={{ alignSelf: 'flex-start' }} onPress={() => scheduleSearchIndex(true)} />
        ) : null}
      </View>
      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8, paddingVertical: 12 }}
        keyExtractor={(item) => item.key}
        ListEmptyComponent={<Text variant="small" color="dim">{empty}</Text>}
        renderSectionHeader={({ section }) => <Text variant="title" style={{ marginTop: 10 }}>{section.title}</Text>}
        ListFooterComponent={sections.length && term.length >= 2 && (results?.query !== term || results?.error)
          ? <Text variant="small" color="dim">{results?.query === term ? t('search.footer.indexError') : t('search.footer.searching')}</Text>
          : undefined}
        renderItem={({ item }) => {
          if (item.kind === 'book') {
            const { book } = item;
            return (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={t('search.bookA11y', { title: book.title, author: book.author })}
                onPress={() => nav.navigate('BookDetail', { bookId: book.id })}
                style={{ minHeight: 44, padding: 12, borderRadius: 16, backgroundColor: c.surface2 }}
              >
                <Text variant="small" weight={700}>{book.title}</Text>
                <Text variant="caption" color="dim">{book.author}{book.series ? ` · ${book.series}` : ''}</Text>
              </PressableScale>
            );
          }
          if (item.kind === 'note' || item.kind === 'word') {
            const note = item.kind === 'note' ? item.note : undefined;
            const title = item.kind === 'word' ? item.word.word : item.bookTitle ?? t('search.removedBook');
            const detail = item.kind === 'word' ? item.word.definition : note?.text || note?.quote;
            return (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={item.kind === 'word' ? t('search.wordA11y', { word: item.word.word }) : t('search.noteA11y', { title })}
                onPress={() => item.kind === 'word'
                  ? nav.navigate('Vocabulary', { wordId: item.word.id })
                  : nav.navigate('SearchNote', { bookId: item.note.bookId, noteId: item.note.id })}
                style={{ minHeight: 44, padding: 12, borderRadius: 16, backgroundColor: c.surface2 }}
              >
                <Text variant="caption" color="dim">{title}</Text>
                <Text variant="small" numberOfLines={3}>{detail}</Text>
              </PressableScale>
            );
          }
          const { hit, format } = item;
          return (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t('search.passageA11y', { label: hit.label })}
            accessibilityHint={t('search.passageHint')}
            onPress={() => nav.navigate('Reader', {
              bookId: hit.bookId,
              passage: { target: format === 'epub' ? hit.chapter : hit.page, mark: snippetMark(hit.snippet) || term, offset: hit.matchOffset },
            })}
            style={{ minHeight: 44, padding: 12, borderRadius: 16, backgroundColor: c.surface2 }}
          >
            <Text variant="caption" color="dim">{hit.label}</Text>
            <Text variant="small">
              {hit.snippet.split(/(\x01[^\x02]*\x02)/).map((part, i) => part.startsWith('\x01')
                ? <Text key={i} variant="small" weight={800} color="accent">{part.slice(1, -1)}</Text>
                : part)}
            </Text>
          </PressableScale>
          );
        }}
      />
    </Screen>
  );
}
