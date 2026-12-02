import { useEffect, useState } from 'react';
import { useT } from '@/core/i18n';
import { buildServerSearchQuery, matchCatalogBooks, matchProviderDownloads, type DownloadOption } from '@/data/discover/matchDownload';
import type { RecommendedBook } from '@/data/discover/types';
import { fetchLibrary, fetchLibraryBook, fetchProviders, searchProvider } from '@/data/server/library';

export function useDownloadOptions(book: RecommendedBook | null, hasServer: boolean) {
  const t = useT();
  const [checkingServer, setCheckingServer] = useState(false);
  const [canImportFromSources, setCanImportFromSources] = useState(true);
  const [downloadOptions, setDownloadOptions] = useState<DownloadOption[]>([]);
  // Verifica automaticamente disponibilidade no catálogo e nas fontes do servidor
  useEffect(() => {
    setDownloadOptions([]);
    if (!book || !hasServer) {
      setCheckingServer(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    const searchQuery = buildServerSearchQuery(book);
    setCheckingServer(true);

    async function probeServer() {
      try {
        if (book!.serverLibraryId) {
          const entry = await fetchLibraryBook(book!.serverLibraryId);
          if (!active) return;
          const opts = matchCatalogBooks(book!, [entry]);
          setDownloadOptions(
            opts.length
              ? opts
              : [
                  {
                    kind: 'catalog',
                    id: `cat:${entry.id}`,
                    title: entry.title,
                    author: entry.author,
                    format: entry.format,
                    sizeBytes: entry.size,
                    language: entry.language,
                    sourceName: t('explore.rec.serverCatalog'),
                    catalogEntry: entry,
                    score: 10,
                  },
                ],
          );
          setCheckingServer(false);
          return;
        }

        const [catalogRes, providersRes] = await Promise.allSettled([
          fetchLibrary(searchQuery, 0),
          fetchProviders(),
        ]);
        if (!active) return;

        const catalogMatches =
          catalogRes.status === 'fulfilled'
            ? matchCatalogBooks(book!, catalogRes.value.books)
            : [];

        if (catalogMatches.length > 0) {
          setDownloadOptions(catalogMatches);
          setCheckingServer(false);
          return;
        }

        if (providersRes.status === 'fulfilled') {
          const { providers, canImport } = providersRes.value;
          setCanImportFromSources(canImport);
          if (providers.length > 0 && searchQuery.length >= 2) {
            const nameMap = new Map(providers.map((p) => [p.id, p.name]));
            const providerResults = await Promise.allSettled(
              providers.slice(0, 4).map((p) =>
                searchProvider(p.id, searchQuery, 1, {}, controller.signal).then((r) =>
                  r.items.map((item) => ({ ...item, providerId: p.id, providerName: p.name })),
                ),
              ),
            );
            if (!active) return;
            const allItems = providerResults.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
            const matched = matchProviderDownloads(book!, allItems, nameMap);
            setDownloadOptions(matched);
          }
        }
      } catch {
        // Mantém fallback para busca manual nas fontes
      } finally {
        if (active) setCheckingServer(false);
      }
    }

    void probeServer();
    return () => {
      active = false;
      controller.abort();
    };
  }, [book?.id, hasServer, t]);

  return { checkingServer, canImportFromSources, downloadOptions };
}
