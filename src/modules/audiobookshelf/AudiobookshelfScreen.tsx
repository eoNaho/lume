import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, TextInput, View, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { logFailure } from '@/core/diagnostics';
import { useT } from '@/core/i18n';
import { askNotifyPermissionOnce, notifyInBackground } from '@/core/notify';
import { useNav } from '@/core/routes';
import { absCoverSource, importAbsItem, listAbsItems, listAbsLibraries, loadAbs, useAbs } from '@/data/abs/client';
import type { AbsItemSummary, AbsLibrary } from '@/data/abs/parse';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

declare module '@/core/routes' {
  interface RouteMap {
    Audiobookshelf: Record<string, never>;
  }
}

/** Busca e importa audiolivros (e e-books) do Audiobookshelf da pessoa para a estante. */
export function AudiobookshelfScreen() {
  const nav = useNav();
  const t = useT();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { loaded, key } = useAbs();
  const [libraries, setLibraries] = useState<AbsLibrary[] | null>(null);
  const [libIndex, setLibIndex] = useState(0);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<AbsItemSummary[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Andamento por item (0..1) e livros já importados nesta visita (item → livro). */
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [imported, setImported] = useState<Record<string, string>>({});
  const request = useRef(0);

  useEffect(() => {
    if (!loaded) void loadAbs();
  }, [loaded]);

  useEffect(() => {
    if (!key) return;
    listAbsLibraries()
      .then(setLibraries)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [key]);

  const library = libraries?.[libIndex];

  const load = useCallback(
    async (nextPage: number) => {
      if (!library) return;
      const id = ++request.current;
      setLoading(true);
      setError(null);
      try {
        const r = await listAbsItems(library.id, search, nextPage);
        if (id !== request.current) return;
        setItems((prev) => (nextPage === 0 ? r.items : [...prev, ...r.items]));
        setPage(nextPage);
        setHasMore(r.hasMore);
      } catch (e) {
        if (id === request.current) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [library, search],
  );

  useEffect(() => {
    void load(0);
  }, [load]);

  const importItem = async (item: AbsItemSummary) => {
    if (progress[item.id] !== undefined) return;
    setProgress((p) => ({ ...p, [item.id]: 0 }));
    askNotifyPermissionOnce().catch(logFailure('permissão de notificação'));
    try {
      const result = await importAbsItem(item.id, (f) => setProgress((p) => ({ ...p, [item.id]: f })));
      const book = result.added[0];
      if (book) {
        setImported((m) => ({ ...m, [item.id]: book.id }));
        toast.show(t('abs.arrived', { title: book.title }), { label: t('common.open'), onPress: () => nav.navigate('BookDetail', { bookId: book.id }) });
        notifyInBackground(t('serverLibrary.arrivedTitle'), t('serverLibrary.arrived', { title: book.title })).catch(logFailure('aviso de download'));
      } else if (result.duplicates.length || result.restored.length) {
        toast.show(t('abs.alreadyThere', { title: item.title }));
      } else if (result.failed[0]) {
        Alert.alert(t('abs.failed'), `${item.title}\n\n${result.failed[0].error}`);
      }
    } catch (e) {
      Alert.alert(t('abs.failed'), `${item.title}\n\n${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setProgress(({ [item.id]: _, ...rest }) => rest);
    }
  };

  const meta = (item: AbsItemSummary) =>
    [
      item.narrator ? t('audiobook.narratedBy', { name: item.narrator }) : '',
      item.duration ? t('bookDetail.durationValue', { n: Math.round(item.duration / 60) }) : '',
      item.audioFiles === 0 && item.ebookFormat ? item.ebookFormat.toUpperCase() : '',
    ]
      .filter(Boolean)
      .join(' · ');

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="display" size={30} numberOfLines={1} style={{ flex: 1 }}>Audiobookshelf</Text>
      </Reveal>
      {libraries && libraries.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {libraries.map((l, i) => (
            <Button key={l.id} label={l.name} size="sm" variant={i === libIndex ? 'accent' : 'surface'} selected={i === libIndex} onPress={() => setLibIndex(i)} />
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 24, backgroundColor: c.surface2 }}>
        <TextInput
          value={query}
          onChangeText={(v) => {
            setQuery(v);
            if (!v.trim()) setSearch('');
          }}
          onSubmitEditing={() => setSearch(query.trim())}
          maxLength={200}
          placeholder={t('abs.searchPlaceholder')}
          placeholderTextColor={c.faint}
          accessibilityRole="search"
          accessibilityLabel={t('abs.searchPlaceholder')}
          returnKeyType="search"
          autoCorrect={false}
          style={{ flex: 1, color: c.text, fontSize: 16, minHeight: 44 }}
        />
      </View>
      {libraries && libraries.length === 0 ? <Text variant="body" color="dim">{t('abs.noLibraries')}</Text> : null}
      {error ? <Text variant="small" color="dim">{error}</Text> : null}
    </View>
  );

  if (!key) {
    return (
      <Screen glow="right">
        {header}
        <Text variant="body" color="dim">{t('abs.notConnected')}</Text>
      </Screen>
    );
  }

  return (
    <Screen glow="right" scroll={false} contentStyle={{ paddingBottom: 0 }}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 28 + insets.bottom, gap: 10 }}
        initialNumToRender={8}
        windowSize={7}
        ListEmptyComponent={loading || error ? undefined : <Text variant="body" color="dim">{t(search ? 'abs.emptySearch' : 'abs.empty')}</Text>}
        ListFooterComponent={
          loading ? (
            <ActivityIndicator color={c.dim} style={{ marginVertical: 16 }} />
          ) : hasMore ? (
            <Button label={t('abs.more')} variant="ghost" onPress={() => void load(page + 1)} />
          ) : undefined
        }
        renderItem={({ item }) => {
          const pct = progress[item.id];
          const bookId = imported[item.id];
          return (
            <View style={{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.surface2, alignItems: 'center' }}>
              <Image
                accessible={false}
                source={absCoverSource(item.id) as ImageSourcePropType}
                resizeMode="cover"
                style={{ width: 64, height: 64, borderRadius: 8, backgroundColor: c.surface3 }}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="body" weight={700} numberOfLines={2}>{item.title}</Text>
                {item.author ? <Text variant="small" color="dim" numberOfLines={1}>{item.author}</Text> : null}
                {meta(item) ? <Text variant="caption" color="faint" numberOfLines={1}>{meta(item)}</Text> : null}
                {pct !== undefined ? (
                  <Text variant="caption" color="accent" weight={700} accessibilityLiveRegion="polite">{t('abs.downloading', { pct: Math.round(pct * 100) })}</Text>
                ) : null}
              </View>
              {pct !== undefined ? null : bookId ? (
                <Button label={t('common.open')} variant="ghost" size="sm" onPress={() => nav.navigate('BookDetail', { bookId })} />
              ) : item.audioFiles > 0 || item.ebookFormat ? (
                <Button label={t('abs.import')} accessibilityLabel={t('abs.importA11y', { title: item.title })} icon="download" variant="accent" size="sm" onPress={() => void importItem(item)} />
              ) : null}
            </View>
          );
        }}
      />
    </Screen>
  );
}
