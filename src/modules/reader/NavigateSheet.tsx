import { useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/core/i18n';
import type { ReaderTools } from '@/core/module';
import type { Bookmark } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { edgePad } from '@/ui/layout';
import { PageGrid } from './PageGrid';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Sumário e busca, quando o motor do formato oferece. */
  tools: ReaderTools | null;
  bookmarks: Bookmark[];
  currentPage: number;
  totalPages: number;
  onAddBookmark: () => void;
  onRemoveBookmark: (id: string) => void;
  onJumpPage: (page: number) => void;
  initialQuery?: string | null;
  onInitialQueryConsumed?: () => void;
}

type Hit = { target: number; snippet: string; where?: string };

/** Folha do leitor: pular de capítulo, procurar um trecho e voltar a páginas marcadas. */
export function NavigateSheet({ open, onClose, tools, bookmarks, currentPage, totalPages, onAddBookmark, onRemoveBookmark, onJumpPage, initialQuery, onInitialQueryConsumed }: Props) {
  const t = useT();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabsWidth = Math.max(120, Math.min(320, width - edgePad(insets.left, 20) - edgePad(insets.right, 20) - 2));
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [pageInput, setPageInput] = useState('');
  const [pageError, setPageError] = useState(false);
  const searchVersion = useRef(0);

  // quadrinho não tem sumário: a primeira aba vira a grade de páginas
  const tabs = [t(tools?.pageImage ? 'reader.nav.pages' : 'reader.nav.toc'), t('reader.nav.search'), t('reader.nav.bookmarks')];

  const runSearch = async (text = query) => {
    if (!tools?.search || searching || !text.trim()) return;
    const version = ++searchVersion.current;
    setSearching(true);
    try {
      const result = await tools.search(text.trim());
      if (version === searchVersion.current) setHits(result);
    } catch {
      if (version === searchVersion.current) setHits([]);
    } finally {
      if (version === searchVersion.current) setSearching(false);
    }
  };

  useEffect(() => () => { searchVersion.current++; }, []);

  useEffect(() => {
    const search = tools?.search;
    if (!open || !initialQuery || !search) return;
    setTab(1);
    setQuery(initialQuery);
    const version = ++searchVersion.current;
    onInitialQueryConsumed?.();
    void (async () => {
      setSearching(true);
      try {
        const result = await search(initialQuery);
        if (version === searchVersion.current) setHits(result);
      } catch {
        if (version === searchVersion.current) setHits([]);
      } finally {
        if (version === searchVersion.current) setSearching(false);
      }
    })();
  }, [open, initialQuery, tools, onInitialQueryConsumed]);

  const row = { minHeight: 44, justifyContent: 'center' as const, paddingVertical: 8 };
  const empty = (msg: string) => <Text variant="small" color="dim">{msg}</Text>;

  return (
    <Sheet open={open} onClose={onClose} title={t('reader.nav.title')}>
      <View style={{ alignItems: 'center' }}>
        <Segmented key={tabsWidth} options={tabs} index={tab} onChange={setTab} width={tabsWidth} />
      </View>

      {totalPages > 0 ? <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TextInput value={pageInput} onChangeText={(value) => { setPageInput(value); setPageError(false); }} keyboardType="number-pad" placeholder={t('reader.nav.pagePlaceholder', { n: totalPages })} placeholderTextColor={c.faint} accessibilityLabel={t('reader.nav.pagePlaceholder', { n: totalPages })} style={{ flex: 1, minHeight: 44, borderRadius: 16, paddingHorizontal: 14, backgroundColor: c.surface2, color: c.text }} />
          <Button label={t('reader.nav.jump')} onPress={() => {
            const page = Number(pageInput);
            if (!/^\d+$/.test(pageInput.trim()) || !Number.isSafeInteger(page) || page < 1 || page > totalPages) { setPageError(true); return; }
            setPageInput(''); setPageError(false); onClose(); onJumpPage(page);
          }} />
        </View>
        {pageError ? <Text variant="small" color="accent" accessibilityLiveRegion="polite">{t('reader.nav.pageInvalid', { n: totalPages })}</Text> : null}
      </View> : null}

      {tab === 0 && tools?.pageImage && totalPages > 0 ? (
        <PageGrid
          total={totalPages}
          current={currentPage}
          load={tools.pageImage}
          onPick={(page) => {
            onClose();
            tools.goTo(page);
          }}
        />
      ) : tab === 0 ? (
        tools && tools.toc.length > 0 ? (
          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 2 }}>
            {tools.toc.map((entry, i) => (
              <PressableScale
                key={`${entry.target}-${i}`}
                accessibilityLabel={entry.label}
                pressedScale={0.98}
                onPress={() => {
                  onClose();
                  tools.goTo(entry.target);
                }}
                style={{ ...row, paddingLeft: entry.depth * 16 }}
              >
                <Text variant="body" weight={entry.depth === 0 ? 700 : 500}>{entry.label}</Text>
              </PressableScale>
            ))}
          </ScrollView>
        ) : (
          empty(t('reader.nav.noToc'))
        )
      ) : null}

      {tab === 1 ? (
        tools?.search ? (
          <View style={{ gap: 10 }}>
            <TextInput
              value={query}
              onChangeText={(v) => {
                searchVersion.current++;
                setQuery(v);
                setHits(null);
                setSearching(false);
              }}
              placeholder={t('reader.nav.searchPlaceholder')}
              placeholderTextColor={c.faint}
              accessibilityLabel={t('reader.nav.searchPlaceholder')}
              returnKeyType="search"
              onSubmitEditing={() => void runSearch()}
              style={{ height: 48, borderRadius: 24, paddingHorizontal: 18, backgroundColor: c.surface2, color: c.text, fontWeight: '500', fontSize: 15 }}
            />
            <Button label={searching ? t('reader.nav.searching') : t('reader.nav.searchAction')} variant="accent" size="sm" onPress={searching || !query.trim() ? undefined : () => void runSearch()} />
            {hits && hits.length === 0 ? empty(t('reader.nav.noResults')) : null}
            {hits && hits.length > 0 ? (
              <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 2 }}>
                {hits.map((h, i) => {
                  const where = h.where ?? t('reader.nav.chapter', { n: h.target + 1 });
                  return (
                    <PressableScale
                      key={`${h.target}-${i}`}
                      accessibilityLabel={`${where}: ${h.snippet}`}
                      pressedScale={0.98}
                      onPress={() => {
                        onClose();
                        tools.goTo(h.target, query.trim());
                      }}
                      style={row}
                    >
                      <Text variant="caption" color="faint">{where}</Text>
                      <Text variant="small" numberOfLines={2}>{h.snippet}</Text>
                    </PressableScale>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        ) : (
          empty(t('reader.nav.noSearch'))
        )
      ) : null}

      {tab === 2 ? (
        <View style={{ gap: 10 }}>
          <Button label={t('reader.nav.addBookmark', { n: currentPage })} icon="bookmark" variant="accent" size="sm" onPress={onAddBookmark} />
          {bookmarks.length === 0 ? empty(t('reader.nav.noBookmarks')) : null}
          <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 2 }}>
            {[...bookmarks].sort((a, b) => a.page - b.page).map((m) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <PressableScale
                  accessibilityLabel={t('reader.nav.goToPage', { n: m.page })}
                  pressedScale={0.98}
                  onPress={() => {
                    onClose();
                    onJumpPage(m.page);
                  }}
                  style={{ ...row, flex: 1 }}
                >
                  <Text variant="body" weight={700}>{t('reader.place.page', { n: m.page })}</Text>
                  <Text variant="caption" color="dim">
                    {totalPages > 0 ? t('reader.nav.percentOfBook', { n: Math.round((m.page / totalPages) * 100) }) : ''}
                  </Text>
                </PressableScale>
                <PressableScale
                  accessibilityLabel={t('reader.nav.removeBookmark', { n: m.page })}
                  onPress={() => onRemoveBookmark(m.id)}
                  style={{ minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text variant="small" color="dim">{t('common.remove')}</Text>
                </PressableScale>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </Sheet>
  );
}
