import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useT } from '@/core/i18n';
import { logFailure } from '@/core/diagnostics';
import { notifyInBackground } from '@/core/notify';
import { downloadCoverThumb } from '@/data/discover/coverThumb';
import { buildServerSearchQuery, type DownloadOption } from '@/data/discover/matchDownload';
import type { RecommendedBook } from '@/data/discover/types';
import { downloadFromLibrary, fetchLibraryBook, importFromProvider } from '@/data/server/library';
import { useServer } from '@/data/server/session';
import {
  addRecommendedBook,
  dismissRecommendation,
  restoreDismissedRecommendation,
} from '@/domain/actions';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { haptic } from '@/ui/haptics';
import { Book3D } from '@/visual-engine/renderers/Book3D';
import type { VisualBook } from '@/visual-engine/types';
import { RecommendedDownloadSection } from './RecommendedDownloadSection';
import { RecommendedSynopsisSection } from './RecommendedSynopsisSection';
import { useDownloadOptions } from './useDownloadOptions';
import { useSynopsis } from './useSynopsis';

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
  const { c } = useTheme();
  const hasServer = useServer((s) => Boolean(s.token));

  const {
    synopsis,
    loadingSynopsis,
    showingTranslated,
    translating,
    translateError,
    displayedSynopsis,
    handleTranslateSynopsis,
  } = useSynopsis(book);

  const { checkingServer, canImportFromSources, downloadOptions } = useDownloadOptions(book, hasServer);

  const [saving, setSaving] = useState(false);
  const [savedBook, setSavedBook] = useState<Book | null>(null);
  const [downloadedBook, setDownloadedBook] = useState<Book | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadStage, setDownloadStage] = useState<string | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSavedBook(null);
    setDownloadedBook(null);
    setDownloadingId(null);
    setDownloadStage(null);
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
  }, [book?.id]);

  if (!book) return null;

  const serverQuery = buildServerSearchQuery(book);
  const openSources = () => {
    onClose();
    onOpenServerLibrary(serverQuery, 'sources');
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
      notifyInBackground(t('serverLibrary.arrivedTitle'), t('serverLibrary.arrived', { title: localBook.title })).catch(logFailure('aviso de download'));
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

        {hasServer && !downloadedBook ? (
          <RecommendedDownloadSection
            checkingServer={checkingServer}
            canImportFromSources={canImportFromSources}
            downloadOptions={downloadOptions}
            downloadingId={downloadingId}
            downloadStage={downloadStage}
            onDownload={(opt) => void handleDownloadOption(opt)}
            onCancelDownload={handleCancelDownload}
            onOpenSources={openSources}
          />
        ) : null}

        <RecommendedSynopsisSection
          author={book.author}
          genre={book.genre}
          synopsis={synopsis}
          displayedSynopsis={displayedSynopsis}
          loadingSynopsis={loadingSynopsis}
          showingTranslated={showingTranslated}
          translating={translating}
          translateError={translateError}
          onToggleTranslate={() => void handleTranslateSynopsis()}
        />

        {!savedBook && !downloadedBook ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('explore.rec.notInterested')}
            onPress={() => void handleDismiss()}
            hitSlop={8}
            style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center' }}
          >
            <Text variant="caption" color="faint" weight={600}>
              {t('explore.rec.notInterested')}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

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
              <Button label={t('explore.rec.sourcesButton')} size="lg" icon="search" onPress={openSources} />
            ) : null}
          </View>
        )}
      </View>
    </Sheet>
  );
}
