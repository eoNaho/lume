import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, TextInput, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/core/i18n';
import { logFailure } from '@/core/diagnostics';
import { askNotifyPermissionOnce, notifyInBackground } from '@/core/notify';
import { usePrefs } from '@/core/prefs';
import { useNav, type RouteMap } from '@/core/routes';
import { hasLocalFile, useRemoteFiles } from '@/data/server/files';
import {
  downloadFromLibrary,
  fetchLibraryBook,
  importFromProvider,
  libraryCoverSource,
  libraryKey,
  providerCoverSource,
  removeFromLibrary,
  type LibraryBook,
  type ProviderInfo,
  type ProviderItem,
} from '@/data/server/library';
import { useServer } from '@/data/server/session';
import { useBooks } from '@/domain/books';
import type { Book, BookFormat } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Reveal, Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { BookRow } from './BookRow';
import { downloadTitle, EMPTY_STEPS, queueOf, setDownloadStep, setDownloadTitle, useDownloadSteps } from './downloadQueue';
import { metaLine, rowState } from './logic';
import { ProviderFilterPanel } from './ProviderFilterPanel';
import { SeriesGroupCard, type SeriesEditionRowData } from './SeriesGroupCard';
import { groupCatalogBooks, groupProviderItems } from './series';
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

/** Baixar livros do servidor: catálogo compartilhado e fontes com agrupamento por série e modal de filtros. */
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
  const myBooks = useBooks();
  const localByLib = useMemo(
    () => new Map(myBooks.filter((b) => b.libraryId).map((b) => [b.libraryId as string, b])),
    [myBooks],
  );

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

  const {
    providers,
    providerError,
    canImport,
    provider,
    filtersOpen,
    setFiltersOpen,
    languageFilter,
    setLanguageFilter,
    formatFilter,
    setFormatFilter,
    fromYearInput,
    setFromYearInput,
    toYearInput,
    setToYearInput,
    searchFilters,
    filterCount,
    items,
    listedItems,
    setItems,
    hasMore,
    itemState,
    itemError,
    setProviderRetry,
    chooseProvider,
    loadItems,
  } = useProviderSearch(token, tab, q, hideUndownloadable);

  const groupedCatalog = useMemo(() => groupCatalogBooks(books), [books]);
  const groupedSources = useMemo(() => groupProviderItems(listedItems, provider), [listedItems, provider]);

  const openBook = (book: Book) => nav.navigate('BookDetail', { bookId: book.id });
  const announce = (book: Book) => {
    toast.show(t('serverLibrary.inLibrary', { title: book.title }), { label: t('common.open'), onPress: () => openBook(book) });
    notifyInBackground(t('serverLibrary.arrivedTitle'), t('serverLibrary.arrived', { title: book.title })).catch(logFailure('aviso de download'));
  };

  const work = (
    key: string,
    title: string,
    resolve: (onStage: (label: string) => void, signal: AbortSignal) => Promise<LibraryBook>,
    fromSource = false,
  ) => {
    const sameSession = () => {
      const current = useServer.getState();
      return current.token === token && current.url === url;
    };
    const jobs = queueOf(session);
    if (!token || !sameSession() || jobs.has(key)) return;
    const setStep = (label: string | null) => setDownloadStep(session, key, label);
    setDownloadTitle(key, title);
    setStep(t('serverLibrary.step.queued'));
    askNotifyPermissionOnce().catch(logFailure('permissão de notificação'));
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

  const downloadEntry = (entry: LibraryBook) => work(libraryKey(entry.id), entry.title, async () => entry);

  const downloadItem = (p: ProviderInfo, item: ProviderItem, format?: BookFormat) =>
    work(
      `${p.id}:${item.ref}`,
      item.title,
      async (onStage, signal) => {
        const entry = item.libraryId
          ? await fetchLibraryBook(item.libraryId)
          : (await importFromProvider(p.id, item.ref, format, onStage, signal)).book;
        if (useServer.getState().token === token) {
          setItems((prev) => prev.map((i) => (i.ref === item.ref && i.providerId === p.id ? { ...i, libraryId: entry.id } : i)));
        }
        return entry;
      },
      !item.libraryId,
    );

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

  const title = (
    <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
      <Text variant="display" size={30}>{t('serverLibrary.title')}</Text>
    </Reveal>
  );

  const summaryLine = (count: number, seriesCount: number) => {
    if (count <= 0) return null;
    return (
      <Text variant="small" color="dim" style={{ marginTop: 2 }}>
        {seriesCount > 0
          ? t('serverLibrary.summary.withSeries', { n: count, series: seriesCount })
          : t('serverLibrary.summary.results', { n: count })}
      </Text>
    );
  };

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      {title}
      <View style={{ alignItems: 'center' }}>
        <Segmented options={[t('serverLibrary.tab.catalog'), t('serverLibrary.tab.sources')]} index={tab} onChange={setTab} width={260} />
      </View>
      {downloadCount > 0 ? (
        <View style={{ borderRadius: 18, backgroundColor: c.surface2, padding: 12, gap: 8 }}>
          <Text variant="caption" weight={700} color="dim" accessibilityLiveRegion="polite">
            {t('serverLibrary.queue', { n: downloadCount })}
          </Text>
          {Object.entries(steps).map(([key, step]) => (
            <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text variant="small" weight={700} numberOfLines={1}>{downloadTitle(key) ?? key}</Text>
                <Text variant="caption" color="dim" numberOfLines={1}>{step}</Text>
              </View>
              <IconButton icon="close" tone="ghost" size={44} label={t('serverLibrary.cancelDownload', { title: downloadTitle(key) ?? key })} onPress={() => cancelWork(key)} />
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ minHeight: 48, borderRadius: 24, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
        <Icon name="search" size={18} color={c.dim} />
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
        <ProviderFilterPanel
          providers={providers}
          provider={provider}
          canImport={canImport}
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen((open) => !open)}
          filterCount={filterCount}
          languageFilter={languageFilter}
          onLanguageChange={setLanguageFilter}
          formatFilter={formatFilter}
          onFormatChange={setFormatFilter}
          fromYearInput={fromYearInput}
          onFromYearChange={setFromYearInput}
          toYearInput={toYearInput}
          onToYearChange={setToYearInput}
          searchFilters={searchFilters}
          onClearFilters={() => {
            setLanguageFilter(undefined);
            setFormatFilter(undefined);
            setFromYearInput('');
            setToYearInput('');
          }}
          onChooseProvider={chooseProvider}
          resultCount={groupedSources.totalItems}
          hasQuery={q.length >= 2}
        />
      ) : null}

      {tab === 0
        ? summaryLine(total || groupedCatalog.totalItems, groupedCatalog.seriesCount)
        : summaryLine(groupedSources.totalItems, groupedSources.seriesCount)}
    </View>
  );

  const footer = (loading: boolean, more: boolean, load: () => void, error: string | null, loadMore?: () => void) => (
    <View style={{ paddingTop: 14, gap: 10, alignItems: 'center' }}>
      {loading ? <ActivityIndicator color={accent} /> : null}
      {error ? <Text variant="small" color="accent" align="center">{error}</Text> : null}
      {(error || more) && !loading ? <Button label={t(error ? 'serverLibrary.retry' : 'serverLibrary.loadMore')} size="sm" onPress={load} /> : null}
      {error && more && !loading && loadMore ? <Button label={t('serverLibrary.loadMore')} size="sm" onPress={loadMore} /> : null}
    </View>
  );

  const contentPad = { paddingBottom: 28 + insets.bottom } as const;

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
          data={groupedCatalog.rows}
          keyExtractor={(row) => row.id}
          ListHeaderComponent={header}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={contentPad}
          initialNumToRender={8}
          windowSize={7}
          ListEmptyComponent={
            bookState === 'loading' || bookError ? undefined : (
              <View style={{ paddingTop: 8 }}>
                <Text variant="body" color="dim">
                  {q ? t('serverLibrary.empty.search') : t('serverLibrary.empty.catalog')}
                </Text>
                {q ? <Button label={t('serverLibrary.empty.goSources')} variant="accent" size="sm" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => setTab(1)} /> : null}
              </View>
            )
          }
          ListFooterComponent={footer(bookState !== 'idle', nextOffset < total, () => void loadBooks(nextOffset), bookError)}
          renderItem={({ item: row, index }) => {
            if (row.kind === 'series') {
              const first = row.editions[0].item;
              const editions: SeriesEditionRowData[] = row.editions.map((ed) => {
                const b = ed.item;
                const local = localByLib.get(b.id);
                return {
                  key: ed.key,
                  label: ed.label,
                  title: b.title,
                  state: rowState(local, !!local && hasLocalFile(local), busy[libraryKey(b.id)], steps[libraryKey(b.id)]),
                  onDownload: () => void downloadEntry(b),
                  onCancel: () => cancelWork(libraryKey(b.id)),
                  onOpen: () => (local ? openBook(local) : undefined),
                };
              });
              const subtitle = [
                row.author,
                t('serverLibrary.series.editions', { n: row.editions.length }),
                row.format?.toUpperCase(),
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <SeriesGroupCard
                  cover={libraryCoverSource(first)}
                  title={row.title}
                  subtitle={subtitle}
                  editions={editions}
                  defaultExpanded={index === 0}
                  onDownloadAll={() => {
                    for (const ed of editions) {
                      if (ed.state.kind === 'download') ed.onDownload();
                    }
                  }}
                />
              );
            }
            const b = row.item;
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
          data={groupedSources.rows}
          keyExtractor={(row) => row.id}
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
                        : q || hasMore
                          ? t('serverLibrary.empty.page')
                          : t('serverLibrary.empty.prompt')}
              </Text>
            )
          }
          ListFooterComponent={footer(
            itemState !== 'idle' || (!providers && !providerError),
            hasMore,
            () => (providerError ? setProviderRetry((n) => n + 1) : void loadItems(itemError ? 'retry' : 'more')),
            providerError ?? itemError,
            () => void loadItems('more'),
          )}
          renderItem={({ item: row, index }) => {
            if (row.kind === 'series') {
              const sourceId = row.providerId ?? provider;
              const p = providers?.find((x) => x.id === sourceId);
              if (!p) return null;
              const editions: SeriesEditionRowData[] = row.editions.map((ed) => {
                const item = ed.item;
                const local = item.libraryId ? localByLib.get(item.libraryId) : undefined;
                const key = item.libraryId ? libraryKey(item.libraryId) : `${p.id}:${item.ref}`;
                const step = steps[`${p.id}:${item.ref}`] ?? steps[key];
                return {
                  key: ed.key,
                  label: ed.label,
                  title: item.title,
                  state: rowState(local, !!local && hasLocalFile(local), item.libraryId ? busy[libraryKey(item.libraryId)] : undefined, step),
                  locked: !canImport && !item.libraryId,
                  unavailable: item.canDownload === false && !item.libraryId,
                  onDownload: () => {
                    if (!item.libraryId && item.formats.length > 1) setFormatChoice({ provider: p, item });
                    else downloadItem(p, item);
                  },
                  onCancel: () => cancelWork(`${p.id}:${item.ref}`),
                  onOpen: () => (local ? openBook(local) : undefined),
                };
              });
              const subtitle = [
                provider === ALL_PROVIDERS ? (row.providerName ?? p.name) : null,
                row.author,
                t('serverLibrary.series.editions', { n: row.editions.length }),
                row.format?.toUpperCase(),
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <SeriesGroupCard
                  cover={providerCoverSource(row.cover ?? null)}
                  title={row.title}
                  subtitle={subtitle}
                  editions={editions}
                  defaultExpanded={index === 0}
                  onDownloadAll={() => {
                    for (const ed of editions) {
                      if (ed.state.kind === 'download' && !ed.locked && !ed.unavailable) ed.onDownload();
                    }
                  }}
                />
              );
            }

            const item = row.item;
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
                meta={
                  provider === ALL_PROVIDERS
                    ? [item.providerName ?? p.name, details, item.alsoIn?.length ? t('serverLibrary.alsoIn', { sources: item.alsoIn.map((x) => x.providerName).join(', ') }) : '']
                        .filter(Boolean)
                        .join(' · ')
                    : details
                }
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
