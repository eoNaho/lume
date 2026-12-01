import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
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
import { addRecommendedBook } from '@/domain/actions';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { haptic } from '@/ui/haptics';
import { FONT_FAMILY } from '@/visual-engine/fonts';
import { Book3D } from '@/visual-engine/renderers/Book3D';
import type { VisualBook } from '@/visual-engine/types';

export interface RecommendedBookSheetProps {
  book: RecommendedBook | null;
  onClose: () => void;
  onOpenSavedBook: (bookId: string) => void;
  onOpenReader: (bookId: string) => void;
  onOpenServerLibrary: (query: string, tab: 'catalog' | 'sources') => void;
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
 * Folha editorial de um livro recomendado:
 * - Mostra a capa real em Book3D, motivo da recomendação e sinopse sob demanda
 * - Quando conectado ao servidor Lume, verifica automaticamente disponibilidade no catálogo
 *   e nas fontes (Z-Library, Gutenberg, OPDS...), oferecendo download em 1 toque ou busca completa
 * - Permite salvar em "Quero ler" com capa offline mesmo sem servidor
 */
export function RecommendedBookSheet({
  book,
  onClose,
  onOpenSavedBook,
  onOpenReader,
  onOpenServerLibrary,
}: RecommendedBookSheetProps) {
  const { c, accent } = useTheme();
  const hasServer = useServer((s) => Boolean(s.token));

  const [synopsis, setSynopsis] = useState<string | null>(null);
  const [loadingSynopsis, setLoadingSynopsis] = useState(false);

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
        // 1. Se o livro já veio do catálogo do servidor, busca a entrada completa direto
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
                    sourceName: 'Catálogo do servidor',
                    catalogEntry: entry,
                    score: 10,
                  },
                ],
          );
          setCheckingServer(false);
          return;
        }

        // 2. Consulta o catálogo do servidor primeiro (rápido e local na tailnet)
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

        // 3. Não está no catálogo ainda: busca nas fontes habilitadas do servidor (Z-Library, Gutenberg, OPDS...)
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
        // Silencioso: mantém o botão de abrir a busca manual nas fontes
      } finally {
        if (active) setCheckingServer(false);
      }
    }

    void probeServer();
    return () => {
      active = false;
      controller.abort();
    };
  }, [book?.id, hasServer]);

  if (!book) return null;

  const serverQuery = buildServerSearchQuery(book);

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
        description: synopsis ?? book.description,
        thumb,
        queue: true,
      });
      haptic.success();
      setSavedBook(created);
      toast.show(
        isNew
          ? `"${book.title}" entrou na sua fila Quero ler.`
          : `"${book.title}" já estava na sua estante.`,
      );
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Não foi possível salvar este livro.');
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
          setDownloadStage('Preparando download…');
          entry = await fetchLibraryBook(opt.providerItem.libraryId);
        } else {
          setDownloadStage(`Buscando em ${opt.sourceName}…`);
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

      setDownloadStage('Baixando para o aparelho…');
      const localBook = await downloadFromLibrary(
        entry,
        () => setDownloadStage('Salvando na estante…'),
        controller.signal,
      );
      if (controller.signal.aborted) return;

      haptic.success();
      setDownloadedBook(localBook);
      toast.show(`"${localBook.title}" pronto para ler!`, {
        label: 'Ler',
        onPress: () => onOpenReader(localBook.id),
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        toast.show(err instanceof Error ? err.message : 'Falha ao baixar o arquivo.');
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
    <Sheet open={Boolean(book)} onClose={onClose} title="Sugestão de leitura">
      <ScrollView
        style={{ flexShrink: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingBottom: 8 }}
      >
        <View style={{ alignItems: 'center' }}>
          <Book3D book={recommendedToVisualBook(book)} width={116} rotationDeg={6} />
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
          <Text
            style={{
              fontFamily: FONT_FAMILY.serifMedium,
              fontSize: 22,
              lineHeight: 27,
              color: c.text,
              textAlign: 'center',
              marginTop: 2,
            }}
          >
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
            ['Gênero', book.genre],
            ['Páginas', book.pages ? String(book.pages) : '—'],
            ['Ano', book.year ? String(book.year) : '—'],
            ...(book.rating ? [['Nota', `★ ${book.rating.toFixed(1)}`]] : []),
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

        {/* Disponibilidade automática no servidor Lume (Catálogo + Fontes como Z-Library/Gutenberg/OPDS) */}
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
                Baixar pelo seu servidor
              </Text>
              {checkingServer ? <ActivityIndicator size="small" color={accent} /> : null}
            </View>

            {checkingServer ? (
              <Text variant="caption" color="dim">
                Verificando no catálogo e nas fontes habilitadas…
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
                      accessibilityLabel={`Baixar ${opt.title} (${meta})`}
                      onPress={() => {
                        if (locked) {
                          toast.show('Neste servidor, só administradores podem importar das fontes.');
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
                          {opt.kind === 'catalog' ? 'Pronto no catálogo' : opt.title}
                        </Text>
                        <Text variant="caption" color={isBusy ? 'accent' : 'dim'} numberOfLines={1}>
                          {isBusy ? (downloadStage ?? 'Baixando…') : meta}
                        </Text>
                      </View>
                      {isBusy ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Cancelar download"
                          onPress={handleCancelDownload}
                          hitSlop={10}
                          style={{ paddingHorizontal: 8, paddingVertical: 6 }}
                        >
                          <Text variant="caption" color="accent" weight={700}>
                            Cancelar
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
                  accessibilityLabel="Ver todas as edições nas fontes do servidor"
                  onPress={() => {
                    onClose();
                    onOpenServerLibrary(serverQuery, 'sources');
                  }}
                  hitSlop={8}
                  style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                >
                  <Text variant="caption" color="dim" weight={600}>
                    Ver mais edições e idiomas nas fontes →
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <Text variant="caption" color="dim">
                  Nenhuma edição exata apareceu na busca rápida. Você pode procurar outras edições ou idiomas nas fontes.
                </Text>
                <Button
                  label="Buscar nas fontes do servidor"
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

        <View style={{ gap: 6 }}>
          <Text variant="small" weight={700}>
            Sobre a obra
          </Text>
          {loadingSynopsis && !synopsis ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
              <ActivityIndicator size="small" color={accent} />
              <Text variant="small" color="dim">
                Buscando sinopse…
              </Text>
            </View>
          ) : (
            <Text variant="small" color="dim" style={{ lineHeight: 20 }}>
              {synopsis ||
                `Obra de ${book.author} em ${book.genre}. Salve na sua fila Quero ler para acompanhar quando quiser começar.`}
            </Text>
          )}
        </View>
      </ScrollView>

      {/* Ações fixas no rodapé do sheet: sempre visíveis sem precisar rolar */}
      <View style={{ gap: 8, paddingTop: 4 }}>
        {downloadedBook ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              label="Ler agora"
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
              label="Detalhes"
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
            label="Ver na estante"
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
              label={saving ? 'Salvando…' : 'Quero ler'}
              variant="accent"
              size="lg"
              icon="plus"
              style={{ flex: 1 }}
              onPress={saving ? undefined : () => void handleSaveWantToRead()}
            />
            {hasServer ? (
              <Button
                label="Fontes"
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
