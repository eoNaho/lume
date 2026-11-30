import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { hasLocalFile, useRemoteFiles } from '@/data/server/files';
import {
  downloadFromLibrary, fetchLibrary, fetchLibraryBook, fetchProviders, importFromProvider, libraryCoverSource, libraryKey, providerCoverSource, removeFromLibrary, searchProvider, type LibraryBook, type ProviderInfo, type ProviderItem, type ProviderSearchFilters,
} from '@/data/server/library';
import { useServer } from '@/data/server/session';
import { COLL } from '@/domain/actions';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Segmented } from '@/ui/Segmented';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { BookRow } from './BookRow';
import { mergePage, metaLine, rowState } from './logic';

declare module '@/core/routes' {
  interface RouteMap {
    ServerLibrary: Record<string, never> | undefined;
  }
}

const TABS = ['Catálogo', 'Fontes'];
const ALL_PROVIDERS = '__all_sources__';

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
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const token = useServer((s) => s.token);
  const isAdmin = useServer((s) => !!s.user?.isAdmin);
  const busy = useRemoteFiles((s) => s.busy);
  const myBooks = useDocs<Book>(COLL.books);
  const localByLib = useMemo(() => new Map(myBooks.filter((b) => b.libraryId).map((b) => [b.libraryId as string, b])), [myBooks]);

  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim(), 300);
  const [steps, setSteps] = useState<Record<string, string>>({});
  const active = useRef(new Set<string>());
  const setStep = (key: string, v: string | null) =>
    setSteps((s) => {
      const next = { ...s };
      if (v === null) delete next[key];
      else next[key] = v;
      return next;
    });

  // ---- catálogo ----
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState(0);
  const [bookState, setBookState] = useState<'idle' | 'loading' | 'more'>('idle');
  const [bookError, setBookError] = useState<string | null>(null);
  const bookReq = useRef(0);

  const loadBooks = useCallback(
    async (offset: number) => {
      const id = ++bookReq.current;
      setBookState(offset ? 'more' : 'loading');
      setBookError(null);
      if (!offset) {
        setBooks([]);
        setTotal(0);
        setNextOffset(0);
      }
      try {
        const r = await fetchLibrary(q, offset);
        if (id !== bookReq.current) return;
        setBooks((prev) => (offset ? mergePage(prev, r.books, (b) => b.id) : r.books));
        setTotal(r.total);
        setNextOffset(offset + r.books.length);
      } catch (e) {
        if (id === bookReq.current) setBookError(errorText(e));
      } finally {
        if (id === bookReq.current) setBookState('idle');
      }
    },
    [q],
  );
  useEffect(() => {
    if (token && tab === 0) void loadBooks(0);
    return () => { bookReq.current++; };
  }, [token, tab, loadBooks]);

  // ---- fontes ----
  const [providers, setProviders] = useState<ProviderInfo[] | null>(null);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [canImport, setCanImport] = useState(true);
  const [provider, setProvider] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [languageFilter, setLanguageFilter] = useState<ProviderSearchFilters['language']>();
  const [formatFilter, setFormatFilter] = useState<ProviderSearchFilters['format']>();
  const [fromYearInput, setFromYearInput] = useState('');
  const [toYearInput, setToYearInput] = useState('');
  const searchFilters = useMemo<ProviderSearchFilters>(() => ({
    language: languageFilter,
    format: formatFilter,
    fromYear: /^\d{4}$/.test(fromYearInput) && Number(fromYearInput) >= 1000 && Number(fromYearInput) <= 2100 ? Number(fromYearInput) : undefined,
    toYear: /^\d{4}$/.test(toYearInput) && Number(toYearInput) >= 1000 && Number(toYearInput) <= 2100 ? Number(toYearInput) : undefined,
  }), [languageFilter, formatFilter, fromYearInput, toYearInput]);
  const appliedSearchFilters = useDebounced(searchFilters, 250);
  const filterCount = [languageFilter, formatFilter, searchFilters.fromYear, searchFilters.toYear].filter(Boolean).length;
  const [items, setItems] = useState<ProviderItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [itemState, setItemState] = useState<'idle' | 'loading' | 'more'>('idle');
  const [itemError, setItemError] = useState<string | null>(null);
  const itemReq = useRef(0);

  const [providerRetry, setProviderRetry] = useState(0);
  const chooseProvider = (id: string) => {
    if (id === ALL_PROVIDERS || id === 'openlibrary') setFormatFilter(undefined);
    setProvider(id);
  };
  useEffect(() => {
    if (!token || tab !== 1) return;
    let active = true;
    setProviderError(null);
    fetchProviders().then((r) => {
      if (!active) return;
      setProviders(r.providers);
      setCanImport(r.canImport);
      setProvider((current) => current === ALL_PROVIDERS ? current : r.providers.find((p) => p.id === current)?.id ?? ALL_PROVIDERS);
      if (!r.providers.length) setItems([]);
    }).catch((e) => {
      if (active) setProviderError(errorText(e));
    });
    return () => { active = false; };
  }, [token, tab, providerRetry]);

  const loadItems = useCallback(
    async (target: number) => {
      if (!provider) return;
      if (q.length < 2) {
        itemReq.current++;
        setItems([]);
        setHasMore(false);
        setItemError(null);
        setItemState('idle');
        return;
      }
      if (appliedSearchFilters.fromYear && appliedSearchFilters.toYear && appliedSearchFilters.fromYear > appliedSearchFilters.toYear) {
        setItems([]);
        setHasMore(false);
        setItemError(null);
        return;
      }
      const id = ++itemReq.current;
      setItemState(target > 1 ? 'more' : 'loading');
      setItemError(null);
      if (target === 1) {
        setItems([]);
        setPage(1);
        setHasMore(false);
      }
      try {
        if (provider === ALL_PROVIDERS) {
          const sources = providers ?? [];
          const results = await Promise.all(sources.map(async (source) => {
            try {
              const result = await searchProvider(source.id, q, target, appliedSearchFilters);
              if (id === itemReq.current) {
                setItems((prev) => mergePage(prev, result.items, (item) => `${item.providerId ?? source.id}:${item.ref}`));
              }
              return { source, result };
            } catch (error) {
              return { source, error };
            }
          }));
          if (id !== itemReq.current) return;
          setPage(target);
          setHasMore(results.some((item) => 'result' in item && item.result?.hasMore === true));
          const errors = results.filter((item): item is typeof item & { error: unknown } => 'error' in item);
          setItemError(errors.length
            ? `Falha em ${errors.map((item) => item.source.name).join(', ')}: ${errors[0].error instanceof Error ? errors[0].error.message : 'Não foi possível consultar esta fonte.'}`
            : null);
          return;
        }
        const r = await searchProvider(provider, q, target, appliedSearchFilters);
        if (id !== itemReq.current) return;
        setItems((prev) => (target > 1 ? mergePage(prev, r.items, (i) => `${i.providerId ?? provider}:${i.ref}`) : r.items));
        setPage(target);
        setHasMore(r.hasMore);
        if (r.errors?.length) setItemError(`Falha em ${r.errors.map((e) => e.providerName).join(', ')}: ${r.errors[0].message}`);
      } catch (e) {
        if (id === itemReq.current) setItemError(errorText(e));
      } finally {
        if (id === itemReq.current) setItemState('idle');
      }
    },
    [provider, providers, q, appliedSearchFilters],
  );
  useEffect(() => {
    if (token && tab === 1 && provider) void loadItems(1);
    return () => { itemReq.current++; };
  }, [token, tab, provider, loadItems]);

  // ---- ações ----
  const openBook = (book: Book) => nav.navigate('BookDetail', { bookId: book.id });
  const announce = (book: Book) => toast.show(`"${book.title}" está na sua estante`, { label: 'Abrir', onPress: () => openBook(book) });

  const work = async (key: string, step: string, fn: () => Promise<void>) => {
    if (active.current.has(key)) return;
    active.current.add(key);
    setStep(key, step);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Não deu para baixar', errorText(e));
    } finally {
      active.current.delete(key);
      setStep(key, null);
    }
  };

  const downloadEntry = (entry: LibraryBook) =>
    work(libraryKey(entry.id), 'Preparando', async () => {
      announce(await downloadFromLibrary(entry));
    });

  const downloadItem = (p: ProviderInfo, item: ProviderItem) =>
    work(`${p.id}:${item.ref}`, item.libraryId ? 'Preparando' : 'Importando no servidor', async () => {
      const request = itemReq.current;
      const entry = item.libraryId ? await fetchLibraryBook(item.libraryId) : (await importFromProvider(p.id, item.ref)).book;
      // a partir daqui a linha acompanha o andamento do download pelo id do catálogo
      if (request === itemReq.current) {
        setItems((prev) => prev.map((i) => (i.ref === item.ref && i.providerId === p.id ? { ...i, libraryId: entry.id } : i)));
      }
      announce(await downloadFromLibrary(entry));
    });

  const confirmRemove = (entry: LibraryBook) => {
    const request = bookReq.current;
    Alert.alert(`Remover "${entry.title}" do catálogo?`, 'Sai para todas as pessoas do servidor. Quem já baixou continua com o próprio exemplar.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () =>
          void removeFromLibrary(entry.id)
            .then(() => {
              if (request === bookReq.current) void loadBooks(0);
            })
            .catch((e) => Alert.alert('Não deu para remover', errorText(e))),
      },
    ]);
  };

  // ---- telas ----
  const title = (
    <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <IconButton icon="arrowLeft" label="Voltar" onPress={() => nav.goBack()} />
      <Text variant="display" size={34}>Baixar livros</Text>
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
        <Segmented options={TABS} index={tab} onChange={setTab} width={260} />
      </View>

      <View style={{ height: 48, borderRadius: 24, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
        <Icon name="search" size={19} color={c.dim} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          maxLength={200}
          placeholder={tab === 0 ? 'Buscar no catálogo' : 'Buscar nas fontes'}
          placeholderTextColor={c.faint}
          accessibilityLabel={tab === 0 ? 'Buscar no catálogo do servidor' : 'Buscar nas fontes de livros'}
          returnKeyType="search"
          autoCorrect={false}
          style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 14 }}
        />
      </View>

      {tab === 1 && providers && providers.length > 0 ? (
        <View style={{ gap: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[
              <PressableScale
                key={ALL_PROVIDERS}
                accessibilityState={{ selected: provider === ALL_PROVIDERS }}
                accessibilityLabel="Buscar em todas as fontes"
                onPress={() => chooseProvider(ALL_PROVIDERS)}
                style={{ paddingHorizontal: 16, height: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: provider === ALL_PROVIDERS ? accent : c.surface2 }}
              >
                <Text variant="body" weight={700} size={13} color={provider === ALL_PROVIDERS ? c.onAccent : c.text}>Todas as fontes</Text>
              </PressableScale>,
              ...providers.map((p) => {
                const on = p.id === provider;
                return (
                  <PressableScale
                    key={p.id}
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`Fonte ${p.name}`}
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
            <Button label={filtersOpen ? 'Ocultar filtros' : `Filtros${filterCount ? ` · ${filterCount}` : ''}`} size="md" onPress={() => setFiltersOpen((open) => !open)} />
            {filterCount ? <Button label="Limpar" variant="ghost" size="md" onPress={() => { setLanguageFilter(undefined); setFormatFilter(undefined); setFromYearInput(''); setToYearInput(''); }} /> : null}
          </View>
          {filtersOpen ? (
            <View style={{ gap: 10, padding: 12, borderRadius: 16, backgroundColor: c.surface2 }}>
              <View style={{ gap: 6 }}>
                <Text variant="caption" color="dim">Idioma</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {([
                    ['Todos', undefined], ['Português', 'pt'], ['English', 'en'], ['Español', 'es'], ['Français', 'fr'], ['Deutsch', 'de'], ['Italiano', 'it'],
                  ] as const).map(([label, value]) => filterChip(label, languageFilter === value, () => setLanguageFilter(value)))}
                </View>
              </View>
              {provider !== ALL_PROVIDERS && provider !== 'openlibrary' ? <View style={{ gap: 6 }}>
                <Text variant="caption" color="dim">Formato</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {([
                    ['Todos', undefined], ['EPUB', 'epub'], ['PDF', 'pdf'], ['CBZ', 'cbz'],
                  ] as const).map(([label, value]) => filterChip(label, formatFilter === value, () => setFormatFilter(value)))}
                </View>
              </View> : null}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text variant="caption" color="dim">Ano inicial</Text>
                  <TextInput value={fromYearInput} onChangeText={(v) => setFromYearInput(v.replace(/\D/g, '').slice(0, 4))} placeholder="Ex.: 1900" placeholderTextColor={c.faint} keyboardType="number-pad" maxLength={4} style={{ height: 44, borderRadius: 12, paddingHorizontal: 12, color: c.text, backgroundColor: c.bg }} />
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text variant="caption" color="dim">Ano final</Text>
                  <TextInput value={toYearInput} onChangeText={(v) => setToYearInput(v.replace(/\D/g, '').slice(0, 4))} placeholder="Ex.: 2025" placeholderTextColor={c.faint} keyboardType="number-pad" maxLength={4} style={{ height: 44, borderRadius: 12, paddingHorizontal: 12, color: c.text, backgroundColor: c.bg }} />
                </View>
              </View>
              <Text variant="caption" color="faint">Livros sem idioma ou ano informado pela fonte continuam na lista.</Text>
              {searchFilters.fromYear && searchFilters.toYear && searchFilters.fromYear > searchFilters.toYear ? (
                <Text variant="caption" color="accent">O ano inicial deve ser menor ou igual ao ano final.</Text>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {tab === 1 && providers && canImport === false ? (
        <Text variant="small" color="dim">Neste servidor só administradores trazem livros das fontes. Você ainda baixa o que já está no catálogo.</Text>
      ) : null}
      {tab === 1 && provider && providers ? (
        <Text variant="caption" color="faint">{provider === ALL_PROVIDERS ? 'A busca consulta todas as fontes habilitadas e identifica de qual delas veio cada livro.' : providers.find((p) => p.id === provider)?.description}</Text>
      ) : null}
    </View>
  );

  const footer = (loading: boolean, more: boolean, load: () => void, error: string | null) => (
    <View style={{ paddingTop: 8, gap: 10, alignItems: 'center' }}>
      {loading ? <ActivityIndicator color={accent} /> : null}
      {error ? <Text variant="small" color="accent" align="center">{error}</Text> : null}
      {(error || more) && !loading ? <Button label={error ? 'Tentar novamente' : 'Carregar mais'} size="sm" onPress={load} /> : null}
    </View>
  );

  const contentPad = { paddingBottom: 28 + insets.bottom, gap: 10 } as const;

  if (!token) {
    return (
      <Screen glow="right">
        {title}
        <Text variant="body" color="dim" style={{ marginTop: 12 }}>
          Entre em Ajustes para ver o catálogo do seu servidor e baixar livros.
        </Text>
        <Button label="Abrir Ajustes" variant="accent" style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={() => nav.navigate('Settings', {})} />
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
                  {q ? 'Nada no catálogo com essa busca.' : 'O catálogo do servidor ainda está vazio. Traga livros pela aba Fontes, ou publique um livro seu pela tela dele.'}
                </Text>
                {q ? <Button label="Buscar nas fontes" variant="accent" size="sm" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => setTab(1)} /> : null}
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
                onOpen={() => (local ? openBook(local) : undefined)}
                onRemove={b.mine || isAdmin ? () => confirmRemove(b) : undefined}
              />
            );
          }}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => `${i.providerId ?? provider}:${i.ref}`}
          ListHeaderComponent={header}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={contentPad}
          initialNumToRender={8}
          windowSize={7}
          ListEmptyComponent={
            itemState === 'loading' || itemError || providerError || !providers ? undefined : providers.length === 0 ? (
              <Text variant="body" color="dim">Nenhuma fonte foi habilitada neste servidor.</Text>
            ) : (
              <Text variant="body" color="dim">
                {!q
                  ? 'Busque um título ou autor nesta fonte.'
                  : q.length < 2
                  ? 'Digite pelo menos 2 caracteres para buscar.'
                  : provider === 'openlibrary'
                  ? 'Nenhuma obra correspondente encontrada nesta página.'
                  : q || hasMore ? 'Nenhum resultado nesta página.' : 'Busque um título ou autor nesta fonte.'}
              </Text>
            )
          }
          ListFooterComponent={footer(
            itemState !== 'idle' || (!providers && !providerError),
            hasMore,
            () => providerError ? setProviderRetry((n) => n + 1) : void loadItems(itemError ? page : hasMore ? page + 1 : 1),
            providerError ?? itemError,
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
                onDownload={() => void downloadItem(p, item)}
                onOpen={() => (local ? openBook(local) : undefined)}
              />
            );
          }}
        />
      )}
    </Screen>
  );
}
