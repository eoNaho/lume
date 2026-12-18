import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { File } from 'expo-file-system';
import { useLocale, useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { Slot } from '@/core/Slot';
import { events } from '@/core/events';
import { findReviewDuplicates } from '@/domain/libraryReview';
import { useDocs } from '@/data/hooks';
import { booksDir, fileInventory, useRemoteFiles } from '@/data/server/files';
import { COLL } from '@/domain/actions';
import type { Book, Collection } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { cacheBytes, clearCache } from './cache';
import { Text } from '@/ui/Text';
import { useBooks, booksSnapshot } from '@/domain/books';

declare module '@/core/routes' {
  interface RouteMap {
    LibraryDiagnostics: undefined;
  }
}

declare module '@/core/module' {
  interface SlotPropsMap {
    'organizer.storage': Record<string, never>;
    'diagnostics.index': Record<string, never>;
  }
}

function inventory(books: readonly Book[], collections: readonly Collection[], review = false) {
  const paths = new Set<string>();
  const bytes = new Map<string, number>();
  const missing: Book[] = [];
  const duplicates = review ? findReviewDuplicates(books) : [];
  const ids = new Set(books.map(book => book.id));
  for (const book of books) {
    const info = fileInventory(book);
    for (const file of info.files) paths.add(file.uri);
    if (info.total) bytes.set(book.id, info.total);
    if (info.missing) missing.push(book);
  }
  const orphans = booksDir().list().filter((item): item is File => item instanceof File
    && /^bk[_-][\w-]+\.(epub|pdf|cbz|cbr|txt)$/i.test(item.name) && !paths.has(item.uri));
  const orphanLinks = collections.reduce((sum, collection) =>
    sum + collection.bookIds.filter((id) => !ids.has(id)).length, 0);
  return { missing, orphans, duplicates, bytes, orphanLinks };
}

const formatSize = (size: number, locale: string) => size >= 1024 * 1024
  ? `${(size / (1024 * 1024)).toLocaleString(locale, { maximumFractionDigits: 1 })} MB`
  : `${Math.ceil(size / 1024)} KB`;

export function LibraryDiagnosticsSection() {
  const t = useT();
  const nav = useNav();
  return <Button label={t('diagnostics.title')} onPress={() => nav.navigate('LibraryDiagnostics')} />;
}

export function DiagnosticsScreen() {
  const t = useT();
  const nav = useNav();
  return <Screen contentStyle={{ gap: 14 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} />
      <Text variant="title" style={{ flex: 1 }}>{t('diagnostics.title')}</Text>
    </View>
    <StoragePanel showDuplicates />
  </Screen>;
}

export function StoragePanel({ showDuplicates = false }: { showDuplicates?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const { c } = useTheme();
  const books = useBooks();
  const collections = useDocs<Collection>(COLL.collections);
  const remote = useRemoteFiles((state) => state.files);
  const busy = useRemoteFiles((state) => Object.keys(state.busy).length > 0);
  const [data, setData] = useState<ReturnType<typeof inventory>>();
  const [message, setMessage] = useState('');
  const [cache, setCache] = useState(0);
  const scan = useCallback(() => {
    try {
      setData(inventory(books, collections, showDuplicates));
      setCache(cacheBytes());
    } catch {
      setMessage(t('diagnostics.scanFailed'));
    }
  }, [books, collections, t, showDuplicates]);

  useEffect(() => {
    scan();
    const off = events.on('book:file-changed', scan);
    return () => { off(); };
  }, [scan, busy]);

  const clean = () => {
    if (!data?.orphans.length || busy) return;
    const selected = new Set(data.orphans.map((file) => file.uri));
    Alert.alert(t('diagnostics.cleanTitle'), t('diagnostics.cleanBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('diagnostics.clean'), style: 'destructive', onPress: () => {
        if (Object.keys(useRemoteFiles.getState().busy).length) {
          setMessage(t('diagnostics.waitTransfers'));
          return;
        }
        let removed = 0;
        try {
          const current = inventory(booksSnapshot(), []);
          for (const file of current.orphans) {
            if (!selected.has(file.uri)) continue;
            file.delete();
            removed++;
          }
          setMessage(t('diagnostics.removed', { n: removed }));
        } catch {
          setMessage(t('diagnostics.removedPartial', { n: removed }));
        }
        scan();
      } },
    ]);
  };

  const card = { borderRadius: 18, padding: 14, gap: 8, backgroundColor: c.surface2 };
  return (
    <View style={{ gap: 14 }}>
      <Button label={t('diagnostics.scan')} onPress={() => { setMessage(''); scan(); }} />
      {message ? <Text variant="small" accessibilityLiveRegion="polite">{message}</Text> : null}
      {data ? <>
        <View style={card}>
          <Text variant="title">{t('diagnostics.missingTitle', { n: data.missing.length })}</Text>
          {data.missing.map((book) => (
            <Button key={book.id} variant="ghost" label={book.title} onPress={() => nav.navigate('BookDetail', { bookId: book.id })} />
          ))}
          {data.missing.length ? <Text variant="small" color="dim">{t('diagnostics.missingHint')}</Text> : null}
          {data.missing.some((book) => remote[book.id] || book.libraryId)
            ? <Text variant="small" color="dim">{t('diagnostics.serverCopies')}</Text> : null}
        </View>
        {showDuplicates ? <View style={card}>
          <Text variant="title">{t('diagnostics.duplicatesTitle', { n: data.duplicates.length })}</Text>
          {data.duplicates.length ? <Button label={t('organizer.duplicates')} onPress={() => nav.navigate('Organizer', { section: 'duplicates' })} /> : null}
        </View> : null}
        <View style={card}>
          <Text variant="title">{t('diagnostics.orphansTitle', { n: data.orphans.length })}</Text>
          {data.orphans.map((file) => <Text key={file.uri} variant="small">{file.name} · {formatSize(file.size, locale)}</Text>)}
          {data.orphanLinks ? <Text variant="small" color="dim">{t('diagnostics.orphanLinks', { n: data.orphanLinks })}</Text> : null}
          {data.orphans.length ? <Button label={t('diagnostics.cleanOrphans')} onPress={busy ? undefined : clean} /> : null}
        </View>
        <View style={card}>
          <Text variant="title">{t('diagnostics.spaceTitle')}</Text>
          <Text variant="body">{t('diagnostics.spaceBooks', { size: formatSize([...data.bytes.values()].reduce((total, size) => total + size, 0), locale) })}</Text>
          {collections.map((collection) => <Text key={collection.id} variant="small">{collection.name} · {
            formatSize([...new Set(collection.bookIds)].reduce((total, id) => total + (data.bytes.get(id) ?? 0), 0), locale)
          }</Text>)}
          {collections.length ? <Text variant="caption" color="dim">{t('diagnostics.spaceHint')}</Text> : null}
        </View>
      </> : null}
      <View style={card}>
        <Text variant="title">{t('diagnostics.cacheTitle')}</Text>
        <Text variant="body">{t('diagnostics.cacheSize', { size: formatSize(cache, locale) })}</Text>
        <Text variant="caption" color="dim">{t('diagnostics.cacheHint')}</Text>
        {cache > 0 ? <Button label={t('diagnostics.cacheClear')} onPress={busy ? undefined : () => {
          const freed = clearCache();
          setMessage(t('diagnostics.cacheCleared', { size: formatSize(freed, locale) }));
          scan();
        }} /> : null}
      </View>
      <View style={card}><Slot name="diagnostics.index" /></View>
    </View>
  );
}
