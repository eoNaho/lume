import { useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Slot } from '@/core/Slot';
import { useLocale, useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { docStore } from '@/data/docStore';
import { removeLocalFile } from '@/data/server/files';
import { applyToMany, COLL } from '@/domain/actions';
import type { BookBatchAction } from '@/domain/bookBatch';
import { libraryGenreShelves } from '@/domain/libraryShelves';
import { seriesGroups, seriesKey, volumeOf } from '@/domain/series';
import { progressOf, statusOf, type Book } from '@/domain/types';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton, IconButtonLayout } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { EmptyState } from '@/ui/EmptyState';
import { ProgressBar } from '@/ui/Progress';
import { Screen, Reveal } from '@/ui/Screen';
import { ChoiceChip, Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { PressableScale } from '@/ui/Pressable';
import { drop, growX, stagger } from '@/ui/motion';
import { toast } from '@/ui/Toast';
import { buildBookSpineSpec } from '@/visual-engine/generators/seed';
import { BookSpine } from '@/visual-engine/renderers/BookSpine';
import { ShelfLedge } from '@/visual-engine/renderers/ShelfLedge';
import { toVisualBook } from '@/visual-engine/types';
import { BatchEditSheet } from './BatchEditSheet';
import { useBooks } from '@/domain/books';

const COVER_W = 74;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function LibraryScreen() {
  const nav = useNav();
  const t = useT();
  const locale = useLocale();
  const { c, accent, isLight } = useTheme();
  const books = useBooks();

  const continueBook = useMemo(
    () => books.filter((b) => statusOf(b) === 'reading').sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0))[0],
    [books],
  );
  const sorts = [t('library.sort.recent'), t('library.sort.title'), t('library.sort.author')];
  const filters = [t('library.filter.all'), t('library.filter.reading'), t('library.filter.wantToRead'), t('library.filter.finished'), t('library.filter.favorites')];

  const [sort, setSort] = useState(0);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(0);
  const [bySeries, setBySeries] = useState(false);
  const [viewMode, setViewMode] = useState<'covers' | 'spines'>('covers');
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [editing, setEditing] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const batchLock = useRef(false);
  const selecting = selection !== null;
  const selected = books.filter((book) => selection?.has(book.id));

  const shelves = useMemo(() => {
    const byText = (a: string, b: string) => a.localeCompare(b, locale, { sensitivity: 'base' });
    const q = plain(query.trim());
    const visible = books.filter((b) => {
      if (filter === 1 && statusOf(b) !== 'reading') return false;
      if (filter === 2 && statusOf(b) !== 'unread') return false;
      if (filter === 3 && statusOf(b) !== 'finished') return false;
      if (filter === 4 && !b.favorite) return false;
      return !q || plain(`${b.title} ${b.author} ${b.genre} ${b.series ?? ''} ${(b.tags ?? []).join(' ')}`).includes(q);
    });
    const sorted = [...visible].sort(
      sort === 1 ? (a, b) => byText(a.title, b.title)
      : sort === 2 ? (a, b) => byText(a.author, b.author)
      : (a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt),
    );
    if (bySeries) {
      const groups: [string, Book[], string][] = seriesGroups(sorted).map(({ key, name, books: group }) => [name, group, `series:${key}`]);
      const standalone = sorted.filter((book) => !seriesKey(book.series));
      if (standalone.length) groups.push([t('library.group.standalone'), standalone, 'standalone']);
      return groups;
    }
    return libraryGenreShelves(sorted, locale);
  }, [books, sort, query, filter, bySeries, t, locale]);

  const ledge = [accent, c.surface3, c.text, c.surface2];
  const toggle = (id: string) => setSelection((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const manage = (id: string) => {
    setSelection(null);
    nav.navigate('BookOptions', { bookId: id });
  };
  const runBatch = async (action: BookBatchAction) => {
    if (batchLock.current || !selected.length) return;
    batchLock.current = true;
    setApplying(true);
    try {
      const result = await applyToMany(selected.map(({ id }) => id), action);
      if (!result.count) {
        toast.show(t('library.batch.noChange'));
        setEditing(false);
        return;
      }
      setEditing(false);
      setSelection(null);
      let undoing = false;
      for (const [index, book] of result.deletedBooks.entries()) {
        setTimeout(() => {
          if (undoing || docStore.get<Book>(COLL.books, book.id)) return;
          try { removeLocalFile(book); } catch (error) { console.warn('Não foi possível limpar o arquivo', book.id, error); }
        }, 5500 + index * 16);
      }
      toast.show(t(action.kind === 'delete' ? 'library.batch.deleted' : 'library.batch.changed', { n: result.count }), {
        label: t('library.batch.undo'),
        onPress: () => {
          undoing = true;
          void result.undo().then(({ restored, total }) => {
            toast.show(restored === total ? t('library.batch.undone')
              : restored ? t('library.batch.partlyUndone')
              : t('library.batch.undoConflict'));
          }).catch(() => toast.show(t('library.batch.undoFailed')));
        },
      });
    } catch (error) {
      setEditing(false);
      toast.show(error instanceof Error ? error.message : t('library.batch.failed'));
    } finally {
      batchLock.current = false;
      setApplying(false);
    }
  };

  return (
    <Screen tabBar glow="right" scroll={false}>
      {selecting ? (
        <View style={{ marginBottom: 12, padding: 12, gap: 8, borderRadius: 16, backgroundColor: c.surface2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="body" weight={700} accessibilityLiveRegion="polite">
              {t('library.selection.count', { n: selected.length })}
            </Text>
            <IconButton icon="close" tone="ghost" label={t('library.selection.exit')} onPress={() => setSelection(null)} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button label={t('library.selection.edit')} variant="accent" onPress={selected.length ? () => setEditing(true) : undefined} />
            <Button label={t('library.selection.selectVisible')} variant="ghost" onPress={() => setSelection((previous) =>
              new Set([...(previous ?? []), ...shelves.flatMap(([, list]) => list.map((book) => book.id))]))} />
            {selected.length === 1 ? <Button label={t('library.selection.manage')} variant="ghost" onPress={() => manage(selected[0].id)} /> : null}
            {selected.length > 0 ? <Button label={t('library.selection.clear')} variant="ghost" onPress={() => setSelection(new Set())} /> : null}
          </View>
        </View>
      ) : null}
      <FlatList
        data={shelves}
        keyExtractor={(item) => item[2]}
        extraData={{ selection, viewMode, bySeries }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        ListHeaderComponent={<View>
        {!selecting ? (
          <View style={{ gap: 6, marginBottom: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text variant="title" style={{ flex: 1 }}>{t('library.displayTitle')}</Text>
              <View style={{ flexDirection: 'row', gap: 8, flexShrink: 0 }}>
                <Slot name="library.primary" />
                {books.length > 0 ? (
                  <IconButton icon="sliders" label={t('library.controls.open')} onPress={() => setControlsOpen(true)} />
                ) : null}
                <IconButton icon="shelf" label={t('library.openCollections')} onPress={() => nav.navigate('Collections', { mode: 'collections' })} />
                <IconButton icon="more" label={t('library.more')} onPress={() => setMoreOpen(true)} />
              </View>
            </View>
            <Text variant="small" color="dim" weight={600}>{t('library.shelfCount', { n: books.length })}</Text>
          </View>
        ) : null}

        {books.length > 1 ? (
          <Reveal i={1} style={{ marginTop: 12, gap: 10 }}>
            <View style={{ height: 48, borderRadius: 24, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
              <Icon name="search" size={19} color={c.dim} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('library.searchPlaceholder')}
                placeholderTextColor={c.faint}
                accessibilityLabel={t('library.searchPlaceholder')}
                returnKeyType="search"
                style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 16 }}
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {filters.map((f, i) => (
                <ChoiceChip key={f} label={f} selected={i === filter} onPress={() => setFilter(i)} />
              ))}
            </ScrollView>
          </Reveal>
        ) : null}

        {books.length > 0 && shelves.length === 0 ? (
          <EmptyState
            body={t('library.noResults')}
            action={query || filter ? { label: t('library.clearFilters'), onPress: () => { setQuery(''); setFilter(0); } } : undefined}
          />
        ) : null}

        {books.length === 0 ? <EmptyState body={t('library.emptyHint')} /> : null}

        {continueBook && !selecting && !query && filter === 0 ? (
          <Reveal i={1} style={{ marginTop: 12 }}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={`${t(continueBook.format === 'audio' ? 'home.listenButton' : 'home.continueButton')}: ${continueBook.title}`}
              onPress={() => nav.navigate('Reader', { bookId: continueBook.id })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 20, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border }}
            >
              <Cover cover={continueBook.cover} thumb={continueBook.thumb} title={continueBook.title} author={continueBook.author} width={44} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="label" color="faint">{t('home.continueReading')}</Text>
                <Text variant="body" weight={700} numberOfLines={1}>{continueBook.title}</Text>
                <ProgressBar value={progressOf(continueBook)} height={4} />
              </View>
              <Text variant="small" weight={700} color="dim">{t('common.units.percent', { n: Math.round(progressOf(continueBook) * 100) })}</Text>
            </PressableScale>
          </Reveal>
        ) : null}

        {selecting && shelves.length ? (
          <Text variant="caption" color="dim" align="center" style={{ marginTop: 14 }}>
            {t('library.hint.selecting')}
          </Text>
        ) : null}

        </View>}
        renderItem={({ item: [label, list], index: si }) => (
          <View style={{ marginTop: 18 }}>
            <Reveal i={si} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <Text variant="body" weight={700} style={{ flex: 1 }}>{label}</Text>
              <Text variant="small" color="dim" style={{ flexShrink: 0 }}>{t('library.group.count', { n: list.length })}</Text>
            </Reveal>

            {viewMode === 'spines' ? (
              <View>
                <FlatList
                  horizontal
                  data={list}
                  extraData={selection}
                  keyExtractor={(b) => b.id}
                  showsHorizontalScrollIndicator={false}
                  initialNumToRender={8}
                  maxToRenderPerBatch={6}
                  windowSize={3}
                  removeClippedSubviews
                  contentContainerStyle={{ gap: 2, paddingTop: 14, paddingHorizontal: 6, alignItems: 'flex-end' }}
                  renderItem={({ item: b }) => {
                    const spec = buildBookSpineSpec(toVisualBook(b), { minHeight: 118, maxHeight: 148 });
                    const isSelected = Boolean(selection?.has(b.id));
                    return (
                      <BookSpine
                        spec={spec}
                        selected={isSelected}
                        onLongPress={selecting ? undefined : () => toggle(b.id)}
                        onPress={() => (selecting ? toggle(b.id) : nav.navigate('BookDetail', { bookId: b.id }))}
                      />
                    );
                  }}
                />
                <View style={{ marginTop: -8 }}>
                  <ShelfLedge color={ledge[si % ledge.length]} height={12} isLight={isLight} />
                </View>
              </View>
            ) : (
              <View style={{ height: 146 }}>
                <Animated.View
                  entering={growX(stagger(si, 80, 4))}
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    transformOrigin: 'left',
                  }}
                >
                  <ShelfLedge color={ledge[si % ledge.length]} height={14} isLight={isLight} />
                </Animated.View>
                <FlatList
                  horizontal
                  data={list}
                  extraData={selection}
                  keyExtractor={(b) => b.id}
                  showsHorizontalScrollIndicator={false}
                  initialNumToRender={8}
                  windowSize={5}
                  style={{ position: 'absolute', left: 0, right: 0, bottom: 22, height: 120 }}
                  contentContainerStyle={{ gap: 10, paddingHorizontal: 6, alignItems: 'flex-end' }}
                  renderItem={({ item: b, index: k }) => (
                    <Animated.View entering={k < 10 ? drop(120 + stagger(si, 80, 4) + stagger(k, 40, 8)) : undefined}>
                      <PressableScale
                        pressedScale={0.94}
                        accessibilityLabel={t('library.bookA11y', { title: b.title, author: b.author, volume: bySeries ? volumeOf(b) : undefined })}
                        accessibilityRole={selecting ? 'checkbox' : 'button'}
                        accessibilityState={selecting ? { checked: selection.has(b.id) } : undefined}
                        accessibilityActions={selecting ? undefined : [{ name: 'select', label: t('library.a11y.selectBook') }, { name: 'manage', label: t('library.a11y.manageBook') }]}
                        onAccessibilityAction={(e) => {
                          if (e.nativeEvent.actionName === 'manage') manage(b.id);
                          if (e.nativeEvent.actionName === 'select') toggle(b.id);
                        }}
                        onLongPress={selecting ? undefined : () => toggle(b.id)}
                        onPress={() => selecting ? toggle(b.id) : nav.navigate('BookDetail', { bookId: b.id })}
                      >
                        <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={COVER_W} />
                        {bySeries && seriesKey(b.series) && volumeOf(b) !== undefined ? (
                          <View style={{ position: 'absolute', left: 4, bottom: 4, borderRadius: 8, paddingHorizontal: 6, backgroundColor: c.surface2 }}>
                            <Text variant="caption" weight={700}>{t('library.volumeShort', { n: volumeOf(b) })}</Text>
                          </View>
                        ) : null}
                        {selecting ? (
                          <View pointerEvents="none" style={{
                            position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13,
                            borderWidth: 1, borderColor: c.border, backgroundColor: selection.has(b.id) ? accent : c.surface2,
                            alignItems: 'center', justifyContent: 'center',
                          }}>
                            {selection.has(b.id) ? <Icon name="check" size={16} color={c.onAccent} /> : null}
                          </View>
                        ) : null}
                      </PressableScale>
                    </Animated.View>
                  )}
                />
              </View>
            )}
          </View>
        )}
      />
      {editing ? <BatchEditSheet count={selected.length} busy={applying} onClose={() => setEditing(false)} onApply={(action) => void runBatch(action)} /> : null}
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t('library.more')}>
        <IconButtonLayout.Provider value="row">
          {/* tocar numa ação leva a outra tela; fecha o menu antes para não ficar aberto ao voltar */}
          <View style={{ gap: 8 }} onTouchEnd={() => setTimeout(() => setMoreOpen(false), 250)}>
            <Slot name="library.actions" />
          </View>
        </IconButtonLayout.Provider>
      </Sheet>
      <Sheet open={controlsOpen} onClose={() => setControlsOpen(false)} title={t('library.controls.title')}>
        <Text variant="label" color="faint">{t('library.controls.sort')}</Text>
        <Segmented options={sorts} index={sort} onChange={setSort} />
        {bySeries || books.some((book) => seriesKey(book.series)) ? (
          <>
            <Text variant="label" color="faint">{t('library.controls.group')}</Text>
            <Segmented
              options={[t('library.group.byGenre'), t('library.group.bySeries')]}
              index={bySeries ? 1 : 0}
              onChange={(value) => setBySeries(value === 1)}
            />
          </>
        ) : null}
        <Text variant="label" color="faint">{t('library.controls.view')}</Text>
        <Segmented
          options={[t('library.view.covers'), t('library.view.spines')]}
          index={viewMode === 'spines' ? 1 : 0}
          onChange={(value) => setViewMode(value === 1 ? 'spines' : 'covers')}
        />
      </Sheet>
    </Screen>
  );
}
