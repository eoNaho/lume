import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { File } from 'expo-file-system';
import { useNav } from '@/core/routes';
import { Slot } from '@/core/Slot';
import { events } from '@/core/events';
import { findDuplicate } from '@/data/books/duplicates';
import { normalizeIsbn } from '@/data/books/isbn';
import { docStore } from '@/data/docStore';
import { useDocs } from '@/data/hooks';
import { booksDir, localFileOf, useRemoteFiles } from '@/data/server/files';
import { COLL } from '@/domain/actions';
import type { Book, Collection } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

declare module '@/core/routes' {
  interface RouteMap {
    LibraryDiagnostics: undefined;
  }
}

declare module '@/core/module' {
  interface SlotPropsMap {
    'diagnostics.index': Record<string, never>;
  }
}

function inventory(books: readonly Book[], collections: readonly Collection[]) {
  const paths = new Set<string>();
  const bytes = new Map<string, number>();
  const missing: Book[] = [];
  const duplicates: Book[] = [];
  const seen: Book[] = [];
  const editions = new Set<string>();
  for (const book of books) {
    const file = localFileOf(book);
    paths.add(file.uri);
    if (file.exists && file.size > 0) bytes.set(book.id, file.size);
    else missing.push(book);
    const isbn = normalizeIsbn(book.isbn ?? '');
    if ((isbn && editions.has(isbn)) || (book.uri && findDuplicate(seen, book.uri, book.size))) duplicates.push(book);
    if (isbn) editions.add(isbn);
    seen.push(book);
  }
  const orphans = booksDir().list().filter((item): item is File => item instanceof File
    && /^bk[_-][\w-]+\.(epub|pdf|cbz|cbr|txt)$/i.test(item.name) && !paths.has(item.uri));
  const orphanLinks = collections.reduce((sum, collection) =>
    sum + collection.bookIds.filter((id) => !books.some((book) => book.id === id)).length, 0);
  return { missing, orphans, duplicates, bytes, orphanLinks };
}

const formatSize = (size: number) => size >= 1024 * 1024
  ? `${(size / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
  : `${Math.ceil(size / 1024)} KB`;

export function LibraryDiagnosticsSection() {
  const nav = useNav();
  return <Button label="Diagnóstico da biblioteca" onPress={() => nav.navigate('LibraryDiagnostics')} />;
}

export function DiagnosticsScreen() {
  const nav = useNav();
  const { c } = useTheme();
  const books = useDocs<Book>(COLL.books);
  const collections = useDocs<Collection>(COLL.collections);
  const remote = useRemoteFiles((state) => state.files);
  const busy = useRemoteFiles((state) => Object.keys(state.busy).length > 0);
  const [data, setData] = useState<ReturnType<typeof inventory>>();
  const [message, setMessage] = useState('');
  const scan = useCallback(() => {
    try {
      setData(inventory(books, collections));
    } catch {
      setMessage('Não consegui verificar o armazenamento deste aparelho.');
    }
  }, [books, collections]);

  useEffect(() => {
    scan();
    const off = events.on('book:file-changed', scan);
    return () => { off(); };
  }, [scan, busy]);

  const clean = () => {
    if (!data?.orphans.length || busy) return;
    const selected = new Set(data.orphans.map((file) => file.uri));
    Alert.alert('Limpar arquivos órfãos?', 'Os arquivos listados sem livro associado serão apagados deste aparelho.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Limpar', style: 'destructive', onPress: () => {
        if (Object.keys(useRemoteFiles.getState().busy).length) {
          setMessage('Aguarde as transferências terminarem.');
          return;
        }
        let removed = 0;
        try {
          const current = inventory(docStore.snapshot<Book>(COLL.books), []);
          for (const file of current.orphans) {
            if (!selected.has(file.uri)) continue;
            file.delete();
            removed++;
          }
          setMessage(`${removed} arquivo(s) removido(s).`);
        } catch {
          setMessage(`Removi ${removed} arquivo(s). Não consegui concluir a limpeza.`);
        }
        scan();
      } },
    ]);
  };

  const card = { borderRadius: 18, padding: 14, gap: 8, backgroundColor: c.surface2 };
  return (
    <Screen contentStyle={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <IconButton icon="back" label="Voltar" onPress={() => nav.goBack()} />
        <Text variant="title" style={{ flex: 1 }}>Diagnóstico da biblioteca</Text>
      </View>
      <Button label="Verificar arquivos" onPress={() => { setMessage(''); scan(); }} />
      {message ? <Text variant="small" accessibilityLiveRegion="polite">{message}</Text> : null}
      {data ? <>
        <View style={card}>
          <Text variant="title">Arquivos ausentes ({data.missing.length})</Text>
          {data.missing.map((book) => (
            <Button key={book.id} variant="ghost" label={book.title} onPress={() => nav.navigate('BookDetail', { bookId: book.id })} />
          ))}
          {data.missing.length ? <Text variant="small" color="dim">Abra os detalhes para baixar uma cópia ou anexar um arquivo.</Text> : null}
          {data.missing.some((book) => remote[book.id] || book.libraryId)
            ? <Text variant="small" color="dim">Há livros com referência a uma cópia no servidor.</Text> : null}
        </View>
        <View style={card}>
          <Text variant="title">Possíveis duplicados ({data.duplicates.length})</Text>
          {data.duplicates.map((book) => <Button key={book.id} variant="ghost" label={book.title}
            onPress={() => nav.navigate('BookDetail', { bookId: book.id })} />)}
        </View>
        <View style={card}>
          <Text variant="title">Arquivos órfãos ({data.orphans.length})</Text>
          {data.orphans.map((file) => <Text key={file.uri} variant="small">{file.name} · {formatSize(file.size)}</Text>)}
          {data.orphanLinks ? <Text variant="small" color="dim">{data.orphanLinks} referência(s) a livros ausentes nas coleções.</Text> : null}
          {data.orphans.length ? <Button label="Limpar arquivos órfãos" onPress={busy ? undefined : clean} /> : null}
        </View>
        <View style={card}>
          <Text variant="title">Espaço neste aparelho</Text>
          <Text variant="body">{formatSize([...data.bytes.values()].reduce((total, size) => total + size, 0))} em livros</Text>
          {collections.map((collection) => <Text key={collection.id} variant="small">{collection.name} · {
            formatSize([...new Set(collection.bookIds)].reduce((total, id) => total + (data.bytes.get(id) ?? 0), 0))
          }</Text>)}
          {collections.length ? <Text variant="caption" color="dim">Um livro pode aparecer em mais de uma coleção.</Text> : null}
        </View>
      </> : null}
      <View style={card}><Slot name="diagnostics.index" /></View>
    </Screen>
  );
}
