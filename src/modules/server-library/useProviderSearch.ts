import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchProviders, searchProvider, type ProviderInfo, type ProviderItem, type ProviderSearchFilters } from '@/data/server/library';
import { canOfferDownload, mergePage } from './logic';

export const ALL_PROVIDERS = '__all_sources__';
const errorText = (e: unknown) => e instanceof Error ? e.message : String(e);
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setV(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return v;
}

export function useProviderSearch(token: string | null, tab: number, q: string, hideUndownloadable: boolean) {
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
  const listedItems = useMemo(
    () => (hideUndownloadable ? items.filter(canOfferDownload) : items),
    [hideUndownloadable, items],
  );
  const sourcePages = useRef(new Map<string, { next: number | null; error?: string }>());
  const [hasMore, setHasMore] = useState(false);
  const [itemState, setItemState] = useState<'idle' | 'loading' | 'more'>('idle');
  const [itemError, setItemError] = useState<string | null>(null);
  const itemReq = useRef(0);
  const searchRequest = useRef<AbortController | null>(null);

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

  const loadItems = useCallback(async (mode: 'new' | 'more' | 'retry') => {
    if (mode !== 'new' && searchRequest.current) return;
    const id = ++itemReq.current;
    if (mode === 'new') {
      sourcePages.current = new Map();
      setItems([]);
      setHasMore(false);
      setItemError(null);
    }
    const { fromYear, toYear } = appliedSearchFilters;
    if (!provider || q.length < 2 || (fromYear && toYear && fromYear > toYear)) {
      setItemState('idle');
      return;
    }
    const sources = (providers ?? []).filter((source) => provider === ALL_PROVIDERS || source.id === provider);
    const pages = sourcePages.current;
    const selected = sources.filter((source) => {
      const state = pages.get(source.id);
      if (mode === 'retry') return !!state?.error;
      return !state?.error && state?.next !== null;
    });

    const controller = new AbortController();
    searchRequest.current = controller;
    setItemState(mode === 'new' ? 'loading' : 'more');
    await Promise.all(selected.map(async (source) => {
      const next = pages.get(source.id)?.next ?? 1;
      try {
        const result = await searchProvider(source.id, q, next, appliedSearchFilters, controller.signal);
        if (id !== itemReq.current) return;
        pages.set(source.id, { next: result.hasMore ? next + 1 : null });
        const found = result.items.map((item) => ({ ...item, providerId: source.id }));
        setItems((prev) => mergePage(prev, found, (item) => `${item.providerId}:${item.ref}`));
      } catch (error) {
        if (id !== itemReq.current) return;
        pages.set(source.id, { next, error: errorText(error) });
      }
    }));
    if (id !== itemReq.current) return;
    searchRequest.current = null;
    const issues = sources.flatMap((source) => {
      const error = pages.get(source.id)?.error;
      return error ? [`${source.name}: ${error}`] : [];
    });
    setItemError(issues.length ? issues.join('\n') : null);
    setHasMore([...pages.values()].some((source) => source.next !== null && !source.error));
    setItemState('idle');
  }, [provider, providers, q, appliedSearchFilters]);

  useEffect(() => {
    if (token && tab === 1) void loadItems('new');
    return () => {
      itemReq.current++;
      searchRequest.current?.abort();
      searchRequest.current = null;
    };
  }, [token, tab, loadItems]);

  return { providers, providerError, canImport, provider, filtersOpen, setFiltersOpen, languageFilter, setLanguageFilter,
    formatFilter, setFormatFilter, fromYearInput, setFromYearInput, toYearInput, setToYearInput, searchFilters, filterCount,
    items, listedItems, setItems, hasMore, itemState, itemError, setProviderRetry, chooseProvider, loadItems };
}
