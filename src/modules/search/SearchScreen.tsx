import { useEffect, useMemo, useState } from 'react';
import { SectionList, TextInput, View } from 'react-native';
import { useNav } from '@/core/routes';
import { snippetMark, supportsLibrarySearch, type SearchHit } from '@/data/books/librarySearch';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import type { Book, Note, VocabWord } from '@/domain/types';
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

type Result =
  | { kind: 'passage'; key: string; hit: SearchHit; format: Book['format'] }
  | { kind: 'note'; key: string; note: Note; bookTitle?: string }
  | { kind: 'word'; key: string; word: VocabWord };

const searchableText = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function SearchButton() {
  const nav = useNav();
  return <IconButton icon="search" label="Buscar na biblioteca" onPress={() => nav.navigate('Search')} />;
}

export function SearchIndexDiagnostics() {
  const { done, total, skipped, checkedAt, stale, running, error } = useSearchIndex();
  return <>
    <Text variant="title">Índice de busca</Text>
    <Text variant="small" color="dim" accessibilityLiveRegion="polite">
      {error ? 'A última atualização do índice falhou.'
        : running ? `Indexando ${done} de ${total} livros…`
        : stale ? 'Há uma atualização do índice pendente.'
        : checkedAt ? `${done - skipped} de ${total} com texto no índice. Verificado em ${new Date(checkedAt).toLocaleString('pt-BR')}.`
        : 'O índice ainda não foi verificado nesta sessão.'}
    </Text>
    {skipped > 0 ? <Text variant="small" color="dim">{skipped} livro(s) sem texto indexado. PDFs escaneados, só com imagens, ficam fora da busca.</Text> : null}
    <Button label="Reindexar livros" onPress={running ? undefined : () => scheduleSearchIndex('all')} />
  </>;
}

export function SearchScreen() {
  const { c } = useTheme();
  const nav = useNav();
  const books = useDocs<Book>(COLL.books);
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
    const matchingNotes: Result[] = notes.filter((note) => matches(note.quote, note.text)).slice(0, 50)
      .map((note) => ({ kind: 'note', key: note.id, note, bookTitle: known.get(note.bookId)?.title }));
    const matchingWords: Result[] = words.filter((word) => matches(word.word, word.definition, word.context)).slice(0, 50)
      .map((word) => ({ kind: 'word', key: word.id, word }));
    if (matchingNotes.length) groups.set('notes', { key: 'notes', title: 'Grifos e notas', data: matchingNotes });
    if (matchingWords.length) groups.set('vocabulary', { key: 'vocabulary', title: 'Vocabulário', data: matchingWords });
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
  }, [books, notes, words, results, term]);

  const empty = term.length < 2 ? 'Digite pelo menos duas letras para buscar.'
    : results?.query !== term ? 'Buscando…'
    : results.error ? 'Não consegui consultar o índice.'
    : running ? 'Ainda não há resultados nos livros indexados.'
    : total === 0 || done === skipped ? 'Nenhum livro está no índice. Baixe um EPUB, TXT ou PDF com texto neste aparelho.'
    : 'Nenhum resultado encontrado.';

  return (
    <Screen scroll={false} glow="right">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <IconButton icon="back" label="Voltar" onPress={() => nav.goBack()} />
          <Text variant="title">Buscar na biblioteca</Text>
        </View>
        <TextInput
          accessibilityLabel="Buscar em livros, notas e vocabulário"
          placeholder="Passagem, anotação ou palavra"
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
        keyExtractor={(item) => item.key}
        ListEmptyComponent={<Text variant="small" color="dim">{empty}</Text>}
        renderSectionHeader={({ section }) => <Text variant="title" style={{ marginTop: 10 }}>{section.title}</Text>}
        ListFooterComponent={sections.length && term.length >= 2 && (results?.query !== term || results?.error)
          ? <Text variant="small" color="dim">{results?.query === term ? 'Não consegui consultar o índice dos livros.' : 'Buscando nos livros…'}</Text>
          : undefined}
        renderItem={({ item }) => {
          if (item.kind === 'note' || item.kind === 'word') {
            const note = item.kind === 'note' ? item.note : undefined;
            const title = item.kind === 'word' ? item.word.word : item.bookTitle ?? 'Livro removido';
            const detail = item.kind === 'word' ? item.word.definition : note?.text || note?.quote;
            return (
              <PressableScale
                accessibilityRole="button"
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
            accessibilityHint="Abre o livro na passagem encontrada"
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
