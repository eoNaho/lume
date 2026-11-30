import { useEffect, useMemo, useState } from 'react';
import { SectionList, TextInput, View } from 'react-native';
import { useNav } from '@/core/routes';
import { snippetMark, supportsLibrarySearch, type SearchHit } from '@/data/books/librarySearch';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { findLibraryText, scheduleSearchIndex, useSearchIndex } from './indexer';

declare module '@/core/routes' {
  interface RouteMap {
    Search: undefined;
  }
}

export function SearchButton() {
  const nav = useNav();
  return <IconButton icon="search" label="Buscar no texto da estante" onPress={() => nav.navigate('Search')} />;
}

export function SearchScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const books = useDocs<Book>(COLL.books);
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
    const groups = new Map<string, { key: string; title: string; format: Book['format']; data: SearchHit[] }>();
    const seen = new Set<string>();
    if (results?.query !== term || term.length < 2) return [];
    for (const hit of results.hits) {
      const book = known.get(hit.bookId);
      if (!book || !supportsLibrarySearch(book.format)) continue;
      const key = `${hit.bookId}:${hit.chapter}:${hit.matchOffset}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const group = groups.get(book.id) ?? { key: book.id, title: book.title, format: book.format, data: [] };
      group.data.push(hit);
      groups.set(book.id, group);
    }
    return [...groups.values()];
  }, [books, results, term]);

  const empty = term.length < 2 ? 'Digite pelo menos duas letras para buscar.'
    : results?.query !== term ? 'Buscando…'
    : results.error ? 'Não consegui consultar o índice.'
    : running ? 'Ainda não há resultados nos livros indexados.'
    : total === 0 || done === skipped ? 'Nenhum livro está no índice. Baixe um EPUB, TXT ou PDF com texto neste aparelho.'
    : 'Nenhuma passagem encontrada.';

  return (
    <Screen scroll={false} glow="right">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <IconButton icon="back" label="Voltar" onPress={() => nav.goBack()} />
          <Text variant="title">Buscar no texto</Text>
        </View>
        <TextInput
          accessibilityLabel="Trecho a buscar nos livros"
          placeholder="Digite uma passagem"
          placeholderTextColor={c.faint}
          value={query}
          onChangeText={setQuery}
          maxLength={120}
          autoCorrect={false}
          returnKeyType="search"
          style={{ minHeight: 48, paddingHorizontal: 14, borderRadius: 16, backgroundColor: c.surface2, color: c.text }}
        />
        <Text variant="small" color="dim" accessibilityLiveRegion="polite">
          {error ? 'Não consegui atualizar o índice.' : running ? `Indexando livros · ${done} de ${total}`
            : `${Math.max(0, done - skipped)} de ${total} no índice deste aparelho${skipped ? ` · ${skipped} sem texto no índice` : ''}`}
        </Text>
        {!running && (error || skipped > 0 || total === 0) ? (
          <Button label="Indexar agora" style={{ alignSelf: 'flex-start' }} onPress={() => scheduleSearchIndex(true)} />
        ) : null}
      </View>
      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8, paddingVertical: 12 }}
        keyExtractor={(hit) => `${hit.bookId}:${hit.chapter}:${hit.start}`}
        ListEmptyComponent={<Text variant="small" color="dim">{empty}</Text>}
        renderSectionHeader={({ section }) => <Text variant="title" style={{ marginTop: 10 }}>{section.title}</Text>}
        renderItem={({ item, section }) => (
          <PressableScale
            accessibilityRole="button"
            accessibilityHint="Abre o livro na passagem encontrada"
            onPress={() => nav.navigate('Reader', {
              bookId: item.bookId,
              passage: { target: section.format === 'epub' ? item.chapter : item.page, mark: snippetMark(item.snippet) || term, offset: item.matchOffset },
            })}
            style={{ minHeight: 44, padding: 12, borderRadius: 16, backgroundColor: c.surface2 }}
          >
            <Text variant="caption" color="dim">{item.label}</Text>
            <Text variant="small">
              {item.snippet.split(/(\x01[^\x02]*\x02)/).map((part, i) => part.startsWith('\x01')
                ? <Text key={i} variant="small" weight={800} color="accent">{part.slice(1, -1)}</Text>
                : part)}
            </Text>
          </PressableScale>
        )}
      />
    </Screen>
  );
}
