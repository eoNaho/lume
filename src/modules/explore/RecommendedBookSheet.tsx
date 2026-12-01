import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useLocale, useT } from '@/core/i18n';
import { fetchWorkSynopsis } from '@/data/discover/api';
import { downloadCoverThumb } from '@/data/discover/coverThumb';
import {
  buildServerSearchQuery,
  formatFileSize,
  matchCatalogBooks,
  matchProviderDownloads,
  type DownloadOption,
} from '@/data/discover/matchDownload';
import type { RecommendedBook } from '@/data/discover/types';
import {
  downloadFromLibrary,
  fetchLibrary,
  fetchLibraryBook,
  fetchProviders,
  importFromProvider,
  searchProvider,
} from '@/data/server/library';
import { useServer } from '@/data/server/session';
import {
  addRecommendedBook,
  dismissRecommendation,
  restoreDismissedRecommendation,
} from '@/domain/actions';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { haptic } from '@/ui/haptics';
import { Book3D } from '@/visual-engine/renderers/Book3D';
import type { VisualBook } from '@/visual-engine/types';

export interface RecommendedBookSheetProps {
  book: RecommendedBook | null;
  onClose: () => void;
  onOpenSavedBook: (bookId: string) => void;
  onOpenReader: (bookId: string) => void;
  onOpenServerLibrary: (query: string, tab: 'catalog' | 'sources') => void;
  onDismissed?: (bookId: string) => void;
}

export function recommendedToVisualBook(item: RecommendedBook): VisualBook {
  return {
    id: item.id,
    isbn: item.isbn,
    title: item.title,
    author: item.author,
    coverUrl: item.coverUrl,
    coverHeaders: item.coverHeaders,
    coverRevision: item.coverUrl ? `ol${item.coverUrl.slice(-14)}` : 'none',
    pageCount: item.pages,
    genres: [item.genre],
    description: item.description,
  };
}

/**
 * Folha de detalhes de um livro recomendado:
 * - Capa real em Book3D, motivo da recomendação e sinopse sob demanda com tradução em 1 toque
 * - Verificação automática no catálogo e fontes do servidor Lume para download direto
 * - Ações: Quero ler (offline), baixar pelo servidor, e "Não tenho interesse" com Desfazer
 */
export function RecommendedBookSheet({
  book,
  onClose,
  onOpenSavedBook,
  onOpenReader,
  onOpenServerLibrary,
  onDismissed,
}: RecommendedBookSheetProps) {
  const t = useT();
  const locale = useLocale();
  const { c, accent } = useTheme();
  const hasServer = useServer((s) => Boolean(s.token));

  const [synopsis, setSynopsis] = useState<string | null>(null);
  const [loadingSynopsis, setLoadingSynopsis] = useState(false);
  const [translatedSynopsis, setTranslatedSynopsis] = useState<string | null>(null);
  const [showingTranslated, setShowingTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  // Busca automática no servidor (catálogo + fontes)
  const [checkingServer, setCheckingServer] = useState(false);
  const [canImportFromSources, setCanImportFromSources] = useState(true);
  const [downloadOptions, setDownloadOptions] = useState<DownloadOption[]>([]);

  // Ações: salvar "Quero ler" ou baixar arquivo pelo servidor
  const [saving, setSaving] = useState(false);
  const [savedBook, setSavedBook] = useState<Book | null>(null);
  const [downloadedBook, setDownloadedBook] = useState<Book | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadStage, setDownloadStage] = useState<string | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);

  // Carrega sinopse completa sob demanda
  useEffect(() => {
    setSavedBook(null);
    setDownloadedBook(null);
    setDownloadingId(null);
    setDownloadStage(null);
    setTranslatedSynopsis(null);
    setShowingTranslated(false);
    setTranslating(false);
    setTranslateError(null);
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;

    setSynopsis(book?.description ?? null);
    if (!book?.workKey) {
      setLoadingSynopsis(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setLoadingSynopsis(true);
    void fetchWorkSynopsis(book.workKey, controller.signal)
      .then((text) => {
        if (active && text) setSynopsis(text);
      })
      .finally(() => {
        if (active) setLoadingSynopsis(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [book?.id, book?.workKey, book?.description]);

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

  if (!book) return null;

  const serverQuery = buildServerSearchQuery(book);
  const displayedSynopsis = showingTranslated && translatedSynopsis ? translatedSynopsis : synopsis;

  const handleTranslateSynopsis = async () => {
    if (!synopsis || translating) return;
    if (translatedSynopsis) {
      setShowingTranslated((v) => !v);
      return;
    }
    setTranslateError(null);
    setTranslating(true);
    try {
      const { Translation } = await import('@hzblj/expo-translation');
      const result = await Translation.translateAsync(synopsis, { to: locale });
      if (result?.text) {
        setTranslatedSynopsis(result.text);
        setShowingTranslated(true);
      }
    } catch {
      setTranslateError(t('explore.rec.translateError'));
    } finally {
      setTranslating(false);
    }
  };

  const handleDismiss = async () => {
    const target = book;
    try {
      await dismissRecommendation({ id: target.id, title: target.title, author: target.author });
      haptic.tap();
      onDismissed?.(target.id);
      onClose();
      toast.show(t('explore.rec.dismissedToast', { title: target.title }), {
        label: t('common.undo'),
        onPress: () => {
          void restoreDismissedRecommendation(target.id);
        },
      });
    } catch {
      toast.show(t('explore.rec.dismissError'));
    }
  };

  const handleSaveWantToRead = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const thumb = await downloadCoverThumb(book.coverUrl, book.coverHeaders);
      const { book: created, created: isNew } = await addRecommendedBook({
        title: book.title,
        author: book.author,
        genre: book.genre,
        pages: book.pages,
        isbn: book.isbn,
        description: displayedSynopsis ?? book.description,
        thumb,
        queue: true,
      });
      haptic.success();
      setSavedBook(created);
      toast.show(
        isNew
          ? t('explore.rec.savedToast', { title: book.title })
          : t('explore.rec.alreadySavedToast', { title: book.title }),
      );
    } catch (err) {
      toast.show(err instanceof Error ? err.message : t('explore.rec.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadOption = async (opt: DownloadOption) => {
    if (downloadingId) return;
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setDownloadingId(opt.id);

    try {
      let entry = opt.catalogEntry;
      if (!entry && opt.kind === 'provider' && opt.providerItem && opt.providerId) {
        if (opt.providerItem.libraryId) {
          setDownloadStage(t('explore.rec.stagePreparing'));
          entry = await fetchLibraryBook(opt.providerItem.libraryId);
        } else {
          setDownloadStage(t('explore.rec.stageFetchingSource', { source: opt.sourceName }));
          const imported = await importFromProvider(
            opt.providerId,
            opt.providerItem.ref,
            opt.format,
            (stage) => setDownloadStage(`${stage}…`),
            controller.signal,
          );
          entry = imported.book;
        }
      }
      if (!entry || controller.signal.aborted) return;

      setDownloadStage(t('explore.rec.stageDownloading'));
      const localBook = await downloadFromLibrary(
        entry,
        () => setDownloadStage(t('explore.rec.stageSaving')),
        controller.signal,
      );
      if (controller.signal.aborted) return;

      haptic.success();
      setDownloadedBook(localBook);
      toast.show(t('explore.rec.readyToReadToast', { title: localBook.title }), {
        label: t('explore.rec.readNow'),
        onPress: () => onOpenReader(localBook.id),
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        toast.show(err instanceof Error ? err.message : t('explore.rec.downloadError'));
      }
    } finally {
      downloadAbortRef.current = null;
      setDownloadingId(null);
      setDownloadStage(null);
    }
  };

  const handleCancelDownload = () => {
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
    setDownloadingId(null);
    setDownloadStage(null);
  };

  return (
    <Sheet open={Boolean(book)} onClose={onClose} title={t('explore.rec.sheetTitle')}>
      <ScrollView
        style={{ flexShrink: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingBottom: 8 }}
      >
        <View style={{ alignItems: 'center' }}>
          <Book3D book={recommendedToVisualBook(book)} width={114} rotationDeg={6} interactive />
        </View>

        <View style={{ alignItems: 'center', gap: 4 }}>
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: c.surface2,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <Text variant="caption" color="accent" weight={700}>
              {book.reason}
            </Text>
          </View>
          <Text variant="headline" align="center" style={{ marginTop: 2 }}>
            {book.title}
          </Text>
          <Text variant="body" color="dim" align="center">
            {book.author}
          </Text>
        </View>

        <View
          style={{
            flexDirection: 'row',
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: c.border,
            paddingVertical: 10,
          }}
        >
          {[
            [t('explore.field.genre'), book.genre],
            [t('explore.rec.pages'), book.pages ? String(book.pages) : '—'],
            [t('explore.rec.year'), book.year ? String(book.year) : '—'],
            ...(book.rating ? [[t('explore.rec.rating'), `★ ${book.rating.toFixed(1)}`]] : []),
          ].map(([label, value], i) => (
            <View
              key={label}
              style={{
                flex: 1,
                alignItems: 'center',
                borderLeftWidth: i ? 1 : 0,
                borderColor: c.border,
                paddingHorizontal: 4,
              }}
            >
              <Text variant="caption" color="dim">
                {label}
              </Text>
              <Text variant="small" weight={700} numberOfLines={1} style={{ marginTop: 2 }}>
                {value}
              </Text>
            </View>
          ))}
        </View>

        {/* Disponibilidade automática no servidor Lume */}
        {hasServer && !downloadedBook ? (
          <View
            style={{
              padding: 12,
              borderRadius: 16,
              backgroundColor: c.surface2,
              borderWidth: 1,
              borderColor: c.border,
              gap: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text variant="small" weight={700}>
                {t('explore.rec.serverDownloadTitle')}
              </Text>
              {checkingServer ? <ActivityIndicator size="small" color={accent} /> : null}
            </View>

            {checkingServer ? (
              <Text variant="caption" color="dim">
                {t('explore.rec.serverChecking')}
              </Text>
            ) : downloadOptions.length > 0 ? (
              <View style={{ gap: 8 }}>
                {downloadOptions.map((opt) => {
                  const isBusy = downloadingId === opt.id;
                  const locked = opt.kind === 'provider' && !opt.providerItem?.libraryId && !canImportFromSources;
                  const sizeLabel = formatFileSize(opt.sizeBytes);
                  const meta = [
                    opt.format ? opt.format.toUpperCase() : null,
                    sizeLabel,
                    opt.language ? opt.language.toUpperCase() : null,
                    opt.sourceName,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <PressableScale
                      key={opt.id}
                      pressedScale={0.98}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('explore.rec.downloadA11y', { title: opt.title })} (${meta})`}
                      onPress={() => {
                        if (locked) {
                          toast.show(t('explore.rec.adminOnlyImport'));
                          return;
                        }
                        if (!downloadingId) void handleDownloadOption(opt);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: 12,
                        backgroundColor: c.surface,
                        borderWidth: 1,
                        borderColor: isBusy ? accent : c.border,
                      }}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="small" weight={700} numberOfLines={1}>
                          {opt.kind === 'catalog' ? t('explore.rec.readyInCatalog') : opt.title}
                        </Text>
                        <Text variant="caption" color={isBusy ? 'accent' : 'dim'} numberOfLines={1}>
                          {isBusy ? (downloadStage ?? t('explore.rec.stageDownloading')) : meta}
                        </Text>
                      </View>
                      {isBusy ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('common.cancel')}
                          onPress={handleCancelDownload}
                          hitSlop={10}
                          style={{ paddingHorizontal: 8, paddingVertical: 6 }}
                        >
                          <Text variant="caption" color="accent" weight={700}>
                            {t('common.cancel')}
                          </Text>
                        </Pressable>
                      ) : (
                        <View
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 17,
                            backgroundColor: locked ? c.surface3 : accent,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name="download" size={16} color={locked ? c.dim : c.onAccent} />
                        </View>
                      )}
                    </PressableScale>
                  );
                })}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('explore.rec.moreEditions')}
                  onPress={() => {
                    onClose();
                    onOpenServerLibrary(serverQuery, 'sources');
                  }}
                  hitSlop={8}
                  style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                >
                  <Text variant="caption" color="dim" weight={600}>
                    {t('explore.rec.moreEditions')}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <Text variant="caption" color="dim">
                  {t('explore.rec.noQuickMatch')}
                </Text>
                <Button
                  label={t('explore.rec.searchSources')}
                  icon="search"
                  size="sm"
                  style={{ alignSelf: 'flex-start' }}
                  onPress={() => {
                    onClose();
                    onOpenServerLibrary(serverQuery, 'sources');
                  }}
                />
              </View>
            )}
          </View>
        ) : null}

        {/* Sinopse com tradução em 1 toque via @hzblj/expo-translation */}
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text variant="small" weight={700}>
              {t('explore.rec.aboutWork')}
            </Text>
            {synopsis ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showingTranslated ? t('explore.rec.showOriginal') : t('explore.rec.translate')}
                onPress={() => void handleTranslateSynopsis()}
                hitSlop={10}
                style={{ minHeight: 32, justifyContent: 'center', paddingHorizontal: 4 }}
              >
                <Text variant="caption" color="accent" weight={700}>
                  {translating
                    ? t('explore.rec.translating')
                    : showingTranslated
                      ? t('explore.rec.showOriginal')
                      : t('explore.rec.translate')}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {loadingSynopsis && !displayedSynopsis ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
              <ActivityIndicator size="small" color={accent} />
              <Text variant="small" color="dim">
                {t('explore.rec.loadingSynopsis')}
              </Text>
            </View>
          ) : (
            <Text variant="small" color="dim" style={{ lineHeight: 20 }}>
              {displayedSynopsis || t('explore.rec.fallbackSynopsis', { author: book.author, genre: book.genre })}
            </Text>
          )}
          {translateError ? (
            <Text variant="caption" color="accent">
              {translateError}
            </Text>
          ) : null}
        </View>

        {/* Feedback negativo discreto */}
        {!savedBook && !downloadedBook ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('explore.rec.notInterested')}
            onPress={() => void handleDismiss()}
            hitSlop={8}
            style={{ alignSelf: 'center', paddingVertical: 6 }}
          >
            <Text variant="caption" color="faint" weight={600}>
              {t('explore.rec.notInterested')}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Ações fixas no rodapé do sheet */}
      <View style={{ gap: 8, paddingTop: 4 }}>
        {downloadedBook ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              label={t('explore.rec.readNow')}
              variant="accent"
              size="lg"
              icon="play"
              style={{ flex: 1 }}
              onPress={() => {
                const id = downloadedBook.id;
                onClose();
                onOpenReader(id);
              }}
            />
            <Button
              label={t('explore.rec.details')}
              size="lg"
              onPress={() => {
                const id = downloadedBook.id;
                onClose();
                onOpenSavedBook(id);
              }}
            />
          </View>
        ) : savedBook ? (
          <Button
            label={t('explore.rec.viewInShelf')}
            variant="accent"
            size="lg"
            onPress={() => {
              const id = savedBook.id;
              onClose();
              onOpenSavedBook(id);
            }}
          />
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              label={saving ? t('explore.rec.saving') : t('explore.status.unread')}
              variant="accent"
              size="lg"
              icon="plus"
              style={{ flex: 1 }}
              onPress={saving ? undefined : () => void handleSaveWantToRead()}
            />
            {hasServer ? (
              <Button
                label={t('explore.rec.sourcesButton')}
                size="lg"
                icon="search"
                onPress={() => {
                  onClose();
                  onOpenServerLibrary(serverQuery, 'sources');
                }}
              />
            ) : null}
          </View>
        )}
      </View>
    </Sheet>
  );
}
