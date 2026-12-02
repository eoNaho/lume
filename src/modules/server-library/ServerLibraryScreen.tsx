import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, ScrollView, TextInput, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useNav, type RouteMap } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { hasLocalFile, useRemoteFiles } from '@/data/server/files';
import {
  downloadFromLibrary, fetchLibraryBook, importFromProvider, libraryCoverSource, libraryKey, providerCoverSource, removeFromLibrary, type LibraryBook, type ProviderInfo, type ProviderItem,
} from '@/data/server/library';
import { useServer } from '@/data/server/session';
import { COLL } from '@/domain/actions';
import type { Book, BookFormat } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Segmented } from '@/ui/Segmented';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { BookRow } from './BookRow';
import { metaLine, rowState } from './logic';
import { EMPTY_STEPS, queueOf, setDownloadStep, useDownloadSteps } from './downloadQueue';
import { useCatalog } from './useCatalog';
import { ALL_PROVIDERS, useProviderSearch } from './useProviderSearch';

declare module '@/core/routes' {
  interface RouteMap {
    ServerLibrary: { query?: string; tab?: 'catalog' | 'sources' } | undefined;
  }
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Baixar livros do servidor: o catálogo compartilhado e as fontes permitidas (que o servidor baixa para o catálogo). */
export function ServerLibraryScreen() {
  const nav = useNav();
  const t = useT();
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const token = useServer((s) => s.token);
  const url = useServer((s) => s.url);
  const session = JSON.stringify([url, token]);
  const isAdmin = useServer((s) => !!s.user?.isAdmin);
  const hideUndownloadable = usePrefs((s) => s.prefs.hideUndownloadable);
  const busy = useRemoteFiles((s) => s.busy);
  const myBooks = useDocs<Book>(COLL.books);
  const localByLib = useMemo(() => new Map(myBooks.filter((b) => b.libraryId).map((b) => [b.libraryId as string, b])), [myBooks]);

  const params = useRoute<RouteProp<RouteMap, 'ServerLibrary'>>().params;
  const [tab, setTab] = useState(params?.tab === 'sources' ? 1 : 0);
  const [query, setQuery] = useState(params?.query ?? '');
  useEffect(() => {
    if (params?.tab !== undefined) setTab(params.tab === 'sources' ? 1 : 0);
    if (params?.query !== undefined) setQuery(params.query);
  }, [params?.tab, params?.query]);
  const q = useDebounced(query.trim(), 300);
  const steps = useDownloadSteps((s) => s.bySession[session] ?? EMPTY_STEPS);
  const downloadCount = Object.keys(steps).length;
  const [formatChoice, setFormatChoice] = useState<{ provider: ProviderInfo; item: ProviderItem } | null>(null);

  const { books, total, nextOffset, bookState, bookError, bookReq, loadBooks } = useCatalog(q, !!token && tab === 0);

  const { providers, providerError, canImport, provider, filtersOpen, setFiltersOpen, languageFilter, setLanguageFilter,
    formatFilter, setFormatFilter, fromYearInput, setFromYearInput, toYearInput, setToYearInput, searchFilters, filterCount,
    items, listedItems, setItems, hasMore, itemState, itemError, setProviderRetry, chooseProvider, loadItems } =
    useProviderSearch(token, tab, q, hideUndownloadable);

  // ---- ações ----
  const openBook = (book: Book) => nav.navigate('BookDetail', { bookId: book.id });
  const announce = (book: Book) => toast.show(t('serverLibrary.inLibrary', { title: book.title }), { label: t('common.open'), onPress: () => openBook(book) });

  const work = (key: string, title: string, resolve: (onStage: (label: string) => void, signal: AbortSignal) => Promise<LibraryBook>, fromSource = false) => {
    const sameSession = () => {
      const current = useServer.getState();
      return current.token === token && current.url === url;
    };
    const jobs = queueOf(session);
    if (!token || !sameSession() || jobs.has(key)) return;
    const setStep = (label: string | null) => setDownloadStep(session, key, label);
    setStep(t('serverLibrary.step.queued'));
    let entry: LibraryBook | undefined;

    jobs.enqueue(key, async (signal) => {
      let importing = fromSource && !entry;
      try {
        if (!sameSession() || signal.aborted) return;
        setStep(t(importing ? 'serverLibrary.step.querying' : 'serverLibrary.step.preparing'));
        entry ??= await resolve(setStep, signal);
        if (!sameSession() || signal.aborted) return;
        importing = false;
        setStep(t('serverLibrary.step.downloading'));
        const book = await downloadFromLibrary(entry, () => setStep(t('serverLibrary.step.saving')), signal);
        if (sameSession() && !signal.aborted) announce(book);
      } catch (e) {
        if (!sameSession() || signal.aborted || errorText(e) === 'Download cancelado.' || errorText(e) === 'Pedido cancelado.') return;
        const retry = entry;
        Alert.alert(t(importing ? 'serverLibrary.failImport' : 'serverLibrary.failDownload'), `${title}\n\n${errorText(e)}`, [
          { text: t('common.close'), style: 'cancel' },
          { text: t('serverLibrary.retry'), onPress: () => work(key, title, retry ? async () => retry : resolve, importing) },
        ]);
      } finally {
        setStep(null);
      }
    });
  };

  const cancelWork = (key: string) => {
    queueOf(session).cancel(key);
    setDownloadStep(session, key, null);
  };

  const downloadEntry = (entry: LibraryBook) =>
    work(libraryKey(entry.id), entry.title, async () => entry);

  const downloadItem = (p: ProviderInfo, item: ProviderItem, format?: BookFormat) =>
    work(`${p.id}:${item.ref}`, item.title, async (onStage, signal) => {
      const entry = item.libraryId
        ? await fetchLibraryBook(item.libraryId)
        : (await importFromProvider(p.id, item.ref, format, onStage, signal)).book;
      if (useServer.getState().token === token) {
        setItems((prev) => prev.map((i) => i.ref === item.ref && i.providerId === p.id ? { ...i, libraryId: entry.id } : i));
      }
      return entry;
    }, !item.libraryId);

  const confirmRemove = (entry: LibraryBook) => {
    const request = bookReq.current;
    Alert.alert(t('serverLibrary.removeConfirmTitle', { title: entry.title }), t('serverLibrary.removeConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.remove'),
        style: 'destructive',
        onPress: () =>
          void removeFromLibrary(entry.id)
            .then(() => {
              if (request === bookReq.current) void loadBooks(0);
            })
            .catch((e) => Alert.alert(t('serverLibrary.removeFailed'), errorText(e))),
      },
    ]);
  };

  // ---- telas ----
  const title = (
    <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
      <Text variant="display" size={34}>{t('serverLibrary.title')}</Text>
    </Reveal>
  );

  const filterChip = (label: string, selected: boolean, onPress: () => void) => (
    <PressableScale
      key={label}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{ paddingHorizontal: 12, minHeight: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: selected ? accent : c.surface2 }}
    >
      <Text variant="small" weight={700} color={selected ? c.onAccent : c.text}>{label}</Text>
    </PressableScale>
  );

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      {title}
      <View style={{ alignItems: 'center' }}>
        <Segmented options={[t('serverLibrary.tab.catalog'), t('serverLibrary.tab.sources')]} index={tab} onChange={setTab} width={260} />
      </View>
      {downloadCount > 0 ? (
        <Text variant="caption" color="dim" accessibilityLiveRegion="polite">
          {t('serverLibrary.queue', { n: downloadCount })}
        </Text>
      ) : null}

      <View style={{ minHeight: 48, borderRadius: 24, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 }}>
        <Icon name="search" size={19} color={c.dim} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          maxLength={200}
          placeholder={t(tab === 0 ? 'serverLibrary.search.catalogPlaceholder' : 'serverLibrary.search.sourcesPlaceholder')}
          placeholderTextColor={c.faint}
          accessibilityRole="search"
          accessibilityLabel={t(tab === 0 ? 'serverLibrary.search.catalogLabel' : 'serverLibrary.search.sourcesLabel')}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 16, minHeight: 44 }}
        />
        {query ? <IconButton icon="close" tone="ghost" size={44} label={t('serverLibrary.search.clear')} onPress={() => setQuery('')} /> : null}
      </View>

      {tab === 1 && providers && providers.length > 0 ? (
        <View style={{ gap: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[
              <PressableScale
                key={ALL_PROVIDERS}
                accessibilityState={{ selected: provider === ALL_PROVIDERS }}
                accessibilityLabel={t('serverLibrary.sources.allLabel')}
                onPress={() => chooseProvider(ALL_PROVIDERS)}
                style={{ paddingHorizontal: 16, height: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: provider === ALL_PROVIDERS ? accent : c.surface2 }}
              >
                <Text variant="body" weight={700} size={13} color={provider === ALL_PROVIDERS ? c.onAccent : c.text}>{t('serverLibrary.sources.all')}</Text>
              </PressableScale>,
              ...providers.map((p) => {
                const on = p.id === provider;
                return (
                  <PressableScale
                    key={p.id}
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={t('serverLibrary.sources.label', { name: p.name })}
                    onPress={() => chooseProvider(p.id)}
                    style={{ paddingHorizontal: 16, height: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? accent : c.surface2 }}
                  >
                    <Text variant="body" weight={700} size={13} color={on ? c.onAccent : c.text}>{p.name}</Text>
                  </PressableScale>
                );
              }),
            ]}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Button label={filtersOpen ? t('serverLibrary.filters.hide') : t('serverLibrary.filters.toggle', { n: filterCount })} size="md" onPress={() => setFiltersOpen((open) => !open)} />
            {filterCount ? <Button label={t('serverLibrary.filters.clear')} variant="ghost" size="md" onPress={() => { setLanguageFilter(undefined); setFormatFilter(undefined); setFromYearInput(''); setToYearInput(''); }} /> : null}
          </View>
          {filtersOpen ? (
            <View style={{ gap: 10, padding: 12, borderRadius: 16, backgroundColor: c.surface2 }}>
              <View style={{ gap: 6 }}>
                <Text variant="caption" color="dim">{t('serverLibrary.filters.language')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {([
                    [t('serverLibrary.filters.all'), undefined], [t('serverLibrary.lang.pt'), 'pt'], ['English', 'en'], ['Español', 'es'], ['Français', 'fr'], ['Deutsch', 'de'], ['Italiano', 'it'],
                  ] as const).map(([label, value]) => filterChip(label, languageFilter === value, () => setLanguageFilter(value)))}
                </View>
              </View>
              {provider !== ALL_PROVIDERS && provider !== 'openlibrary' ? <View style={{ gap: 6 }}>
                <Text variant="caption" color="dim">{t('serverLibrary.filters.format')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {([
                    [t('serverLibrary.filters.all'), undefined], ['EPUB', 'epub'], ['PDF', 'pdf'], ['CBZ', 'cbz'],
                  ] as const).map(([label, value]) => filterChip(label, formatFilter === value, () => setFormatFilter(value)))}
                </View>
              </View> : null}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text variant="caption" color="dim">{t('serverLibrary.filters.fromYear')}</Text>
                  <TextInput accessibilityLabel={t('serverLibrary.filters.fromYear')} value={fromYearInput} onChangeText={(v) => setFromYearInput(v.replace(/\D/g, '').slice(0, 4))} placeholder="Ex.: 1900" placeholderTextColor={c.faint} keyboardType="number-pad" maxLength={4} style={{ height: 44, borderRadius: 12, paddingHorizontal: 12, color: c.text, backgroundColor: c.bg, fontSize: 16 }} />
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text variant="caption" color="dim">{t('serverLibrary.filters.toYear')}</Text>
                  <TextInput accessibilityLabel={t('serverLibrary.filters.toYear')} value={toYearInput} onChangeText={(v) => setToYearInput(v.replace(/\D/g, '').slice(0, 4))} placeholder="Ex.: 2025" placeholderTextColor={c.faint} keyboardType="number-pad" maxLength={4} style={{ height: 44, borderRadius: 12, paddingHorizontal: 12, color: c.text, backgroundColor: c.bg, fontSize: 16 }} />
                </View>
              </View>
              <Text variant="caption" color="faint">{t('serverLibrary.filters.missingHint')}</Text>
              {searchFilters.fromYear && searchFilters.toYear && searchFilters.fromYear > searchFilters.toYear ? (
                <Text variant="caption" color="accent">{t('serverLibrary.filters.yearOrder')}</Text>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {tab === 1 && providers && canImport === false ? (
        <Text variant="small" color="dim">{t('serverLibrary.sources.adminOnly')}</Text>
      ) : null}
      {tab === 1 && provider && providers ? (
        <Text variant="caption" color="faint">{provider === ALL_PROVIDERS ? t('serverLibrary.sources.allHint') : providers.find((p) => p.id === provider)?.description}</Text>
      ) : null}
    </View>
  );

  const footer = (loading: boolean, more: boolean, load: () => void, error: string | null, loadMore?: () => void) => (
    <View style={{ paddingTop: 8, gap: 10, alignItems: 'center' }}>
      {loading ? <ActivityIndicator color={accent} /> : null}
      {error ? <Text variant="small" color="accent" align="center">{error}</Text> : null}
      {(error || more) && !loading ? <Button label={t(error ? 'serverLibrary.retry' : 'serverLibrary.loadMore')} size="sm" onPress={load} /> : null}
      {error && more && !loading && loadMore ? <Button label={t('serverLibrary.loadMore')} size="sm" onPress={loadMore} /> : null}
    </View>
  );

  const contentPad = { paddingBottom: 28 + insets.bottom, gap: 10 } as const;

  if (!token) {
    return (
      <Screen glow="right">
        {title}
        <Text variant="body" color="dim" style={{ marginTop: 12 }}>
          {t('serverLibrary.signIn')}
        </Text>
        <Button label={t('serverLibrary.openSettings')} variant="accent" style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={() => nav.navigate('Settings', {})} />
      </Screen>
    );
  }

  return (
    <Screen glow="right" scroll={false} contentStyle={{ paddingBottom: 0 }}>
      {tab === 0 ? (
        <FlatList
          data={books}
          keyExtractor={(b) => b.id}
          ListHeaderComponent={header}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={contentPad}
          initialNumToRender={8}
          windowSize={7}
          ListEmptyComponent={
            bookState === 'loading' || bookError ? undefined : (
              <View>
                <Text variant="body" color="dim">
                  {q ? t('serverLibrary.empty.search') : t('serverLibrary.empty.catalog')}
                </Text>
                {q ? <Button label={t('serverLibrary.empty.goSources')} variant="accent" size="sm" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => setTab(1)} /> : null}
              </View>
            )
          }
          ListFooterComponent={footer(bookState !== 'idle', nextOffset < total, () => void loadBooks(nextOffset), bookError)}
          renderItem={({ item: b }) => {
            const local = localByLib.get(b.id);
            return (
              <BookRow
                cover={libraryCoverSource(b)}
                title={b.title}
                subtitle={b.author}
                meta={metaLine({ format: b.format, size: b.size, by: b.addedByName })}
                state={rowState(local, !!local && hasLocalFile(local), busy[libraryKey(b.id)], steps[libraryKey(b.id)])}
                onDownload={() => void downloadEntry(b)}
                onCancel={() => cancelWork(libraryKey(b.id))}
                onOpen={() => (local ? openBook(local) : undefined)}
                onRemove={b.mine || isAdmin ? () => confirmRemove(b) : undefined}
              />
            );
          }}
        />
      ) : (
        <FlatList
          data={listedItems}
          keyExtractor={(i) => `${i.providerId ?? provider}:${i.ref}`}
          ListHeaderComponent={header}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={contentPad}
          initialNumToRender={8}
          windowSize={7}
          ListEmptyComponent={
            itemState === 'loading' || itemError || providerError || !providers ? undefined : providers.length === 0 ? (
              <Text variant="body" color="dim">{t('serverLibrary.empty.noSources')}</Text>
            ) : (
              <Text variant="body" color="dim">
                {!q
                  ? t('serverLibrary.empty.prompt')
                  : q.length < 2
                  ? t('serverLibrary.empty.minChars')
                  : listedItems.length === 0 && items.length > 0
                  ? t('serverLibrary.empty.noDownloads')
                  : provider === 'openlibrary'
                  ? t('serverLibrary.empty.openLibrary')
                  : q || hasMore ? t('serverLibrary.empty.page') : t('serverLibrary.empty.prompt')}
              </Text>
            )
          }
          ListFooterComponent={footer(
            itemState !== 'idle' || (!providers && !providerError),
            hasMore,
            () => providerError ? setProviderRetry((n) => n + 1) : void loadItems(itemError ? 'retry' : 'more'),
            providerError ?? itemError,
            () => void loadItems('more'),
          )}
          renderItem={({ item }) => {
            const sourceId = item.providerId ?? provider;
            const p = providers?.find((x) => x.id === sourceId);
            if (!p) return null;
            const local = item.libraryId ? localByLib.get(item.libraryId) : undefined;
            const key = item.libraryId ? libraryKey(item.libraryId) : `${p.id}:${item.ref}`;
            const step = steps[`${p.id}:${item.ref}`] ?? steps[key];
            const details = metaLine({ format: item.formats[0]?.format, size: item.formats[0]?.size, year: item.year, language: item.language });
            return (
              <BookRow
                cover={providerCoverSource(item.cover)}
                title={item.title}
                subtitle={item.author}
                meta={provider === ALL_PROVIDERS ? [item.providerName ?? p.name, details].filter(Boolean).join(' · ') : details}
                state={rowState(local, !!local && hasLocalFile(local), item.libraryId ? busy[libraryKey(item.libraryId)] : undefined, step)}
                locked={!canImport && !item.libraryId}
                unavailable={item.canDownload === false && !item.libraryId}
                onDownload={() => {
                  if (!item.libraryId && item.formats.length > 1) setFormatChoice({ provider: p, item });
                  else downloadItem(p, item);
                }}
                onCancel={() => cancelWork(`${p.id}:${item.ref}`)}
                onOpen={() => (local ? openBook(local) : undefined)}
              />
            );
          }}
        />
      )}
      <Sheet open={!!formatChoice} onClose={() => setFormatChoice(null)} title={t('serverLibrary.formatChoice')}>
        {formatChoice?.item.formats.map(({ format, size }) => (
          <Button
            key={format}
            label={metaLine({ format, size })}
            onPress={() => {
              downloadItem(formatChoice.provider, formatChoice.item, format);
              setFormatChoice(null);
            }}
          />
        ))}
      </Sheet>
    </Screen>
  );
}
