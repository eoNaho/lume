import { useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Slot } from '@/core/Slot';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { docStore } from '@/data/docStore';
import { removeLocalFile } from '@/data/server/files';
import { applyToMany, COLL } from '@/domain/actions';
import type { BookBatchAction } from '@/domain/bookBatch';
import { seriesGroups, seriesKey, volumeOf } from '@/domain/series';
import { statusOf, type Book } from '@/domain/types';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { Screen, Reveal } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { PressableScale } from '@/ui/Pressable';
import { drop, growX, stagger } from '@/ui/motion';
import { toast } from '@/ui/Toast';
import { buildBookSpineSpec } from '@/visual-engine/generators/seed';
import { BookSpine } from '@/visual-engine/renderers/BookSpine';
import { ShelfLedge } from '@/visual-engine/renderers/ShelfLedge';
import { toVisualBook } from '@/visual-engine/types';
import { BatchEditSheet } from './BatchEditSheet';

const COVER_W = 74;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });

export function LibraryScreen() {
  const nav = useNav();
  const t = useT();
  const { c, accent, isLight } = useTheme();
  const books = useDocs<Book>(COLL.books);

  const sorts = [t('library.sort.recent'), t('library.sort.title'), t('library.sort.author')];
  const filters = [t('library.filter.all'), t('library.filter.reading'), t('library.filter.wantToRead'), t('library.filter.finished'), t('library.filter.favorites')];

  const [sort, setSort] = useState(0);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(0);
  const [bySeries, setBySeries] = useState(false);
  const [viewMode, setViewMode] = useState<'covers' | 'spines'>('covers');
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [editing, setEditing] = useState(false);
  const [applying, setApplying] = useState(false);
  const batchLock = useRef(false);
  const selecting = selection !== null;
  const selected = books.filter((book) => selection?.has(book.id));

  const shelves = useMemo(() => {
    const q = plain(query.trim());
    const visible = books.filter((b) => {
      if (filter === 1 && statusOf(b) !== 'reading') return false;
      if (filter === 2 && statusOf(b) !== 'unread') return false;
      if (filter === 3 && statusOf(b) !== 'finished') return false;
      if (filter === 4 && !b.favorite) return false;
      return !q || plain(`${b.title} ${b.author} ${b.genre} ${b.series ?? ''} ${(b.tags ?? []).join(' ')}`).includes(q);
    });
    const sorted = visible.sort(
      sort === 1 ? (a, b) => byText(a.title, b.title)
      : sort === 2 ? (a, b) => byText(a.author, b.author)
      : (a, b) => (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt),
    );
    if (bySeries) {
      const groups: [string, Book[], string][] = seriesGroups(sorted).map(({ key, name, books }) => [name, books, `series:${key}`]);
      const standalone = sorted.filter((book) => !seriesKey(book.series));
      if (standalone.length) groups.push(['Sem série', standalone, 'standalone']);
      return groups;
    }
    const map = new Map<string, Book[]>();
    for (const b of sorted) {
      const list = map.get(b.genre);
      if (list) list.push(b);
      else map.set(b.genre, [b]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => byText(a, b))
      .map(([genre, group]): [string, Book[], string] => [genre, group, `genre:${genre}`]);
  }, [books, sort, query, filter, bySeries]);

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
        toast.show('Nenhum livro precisava dessa alteração.');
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
      const unit = result.count === 1 ? 'livro' : 'livros';
      const verb = action.kind === 'delete' ? (result.count === 1 ? 'apagado' : 'apagados') : (result.count === 1 ? 'alterado' : 'alterados');
      toast.show(`${result.count} ${unit} ${verb}.`, {
        label: 'Desfazer',
        onPress: () => {
          undoing = true;
          void result.undo().then(({ restored, total }) => {
            toast.show(restored === total ? 'Alteração desfeita.'
              : restored ? 'Desfiz as alterações que ainda podiam ser revertidas.'
              : 'Os livros já foram alterados novamente.');
          }).catch(() => toast.show('Não foi possível desfazer a alteração.'));
        },
      });
    } catch (error) {
      setEditing(false);
      toast.show(error instanceof Error ? error.message : 'Não foi possível editar a seleção.');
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
              {selected.length} {selected.length === 1 ? 'livro selecionado' : 'livros selecionados'}
            </Text>
            <IconButton icon="close" tone="ghost" label="Sair da seleção" onPress={() => setSelection(null)} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button label="Editar seleção" variant="accent" onPress={selected.length ? () => setEditing(true) : undefined} />
            <Button label="Selecionar visíveis" variant="ghost" onPress={() => setSelection((previous) =>
              new Set([...(previous ?? []), ...shelves.flatMap(([, list]) => list.map((book) => book.id))]))} />
            {selected.length === 1 ? <Button label="Gerenciar livro" variant="ghost" onPress={() => manage(selected[0].id)} /> : null}
            {selected.length > 0 ? <Button label="Limpar seleção" variant="ghost" onPress={() => setSelection(new Set())} /> : null}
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
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text variant="small" color="dim" weight={600} style={{ flexGrow: 1, minWidth: 120 }}>
              Minha estante · {books.length} livros
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Slot name="library.actions" />
              <IconButton icon="shelf" label="Abrir coleções" onPress={() => nav.navigate('Collections', { mode: 'collections' })} />
            </View>
          </View>
        ) : null}
        {!selecting ? <Reveal>
          <Text variant="display" size={56} align="center" style={{ letterSpacing: 1, lineHeight: 60 }}>
            LIVROS
          </Text>
        </Reveal> : null}

        {books.length > 1 ? (
          <Reveal i={1} style={{ alignItems: 'center', marginTop: 14 }}>
            <Segmented options={sorts} index={sort} onChange={setSort} width={264} />
          </Reveal>
        ) : null}
        {books.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 12 }}>
            {bySeries || books.some((book) => seriesKey(book.series)) ? (
              <Segmented options={['Por gênero', 'Por série']} index={bySeries ? 1 : 0} onChange={(value) => setBySeries(value === 1)} width={206} />
            ) : null}
            <Segmented
              options={[t('library.view.covers'), t('library.view.spines')]}
              index={viewMode === 'spines' ? 1 : 0}
              onChange={(value) => setViewMode(value === 1 ? 'spines' : 'covers')}
              width={184}
            />
          </View>
        ) : null}

        {books.length > 1 ? (
          <Reveal i={2} style={{ marginTop: 14, gap: 10 }}>
            <View style={{ height: 48, borderRadius: 24, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
              <Icon name="search" size={19} color={c.dim} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar na estante"
                placeholderTextColor={c.faint}
                accessibilityLabel="Buscar na estante"
                returnKeyType="search"
                style={{ flex: 1, color: c.text, fontWeight: '500', fontSize: 14 }}
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {filters.map((f, i) => {
                const on = i === filter;
                return (
                  <PressableScale
                    key={f}
                    onPress={() => setFilter(i)}
                    accessibilityState={{ selected: on }}
                    style={{ paddingHorizontal: 16, height: 44, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? accent : c.surface2 }}
                  >
                    <Text variant="body" weight={700} size={13} color={on ? c.onAccent : c.text}>{f}</Text>
                  </PressableScale>
                );
              })}
            </ScrollView>
          </Reveal>
        ) : null}

        {books.length > 0 && shelves.length === 0 ? (
          <Text variant="body" color="dim" align="center" style={{ marginTop: 40 }}>Nenhum livro com esse filtro.</Text>
        ) : null}

        {books.length === 0 ? (
          <Text variant="body" color="dim" align="center" style={{ marginTop: 40 }}>
            Sua estante está vazia. Importe um EPUB, PDF, CBZ ou TXT pelo botão no topo.
          </Text>
        ) : null}

        {shelves.length ? (
          <Text variant="caption" color="dim" align="center" style={{ marginTop: 14 }}>
            {selecting ? 'Toque nas capas para mudar a seleção.' : 'Segure uma capa para selecionar livros.'}
          </Text>
        ) : null}

        </View>}
        renderItem={({ item: [label, list], index: si }) => (
          <View style={{ marginTop: 18 }}>
            <Reveal i={si} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
              <Text variant="body" weight={700}>{label}</Text>
              <Text variant="small" color="dim">{list.length} {list.length === 1 ? 'livro' : 'livros'}</Text>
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
                        accessibilityLabel={`${b.title}, de ${b.author}${bySeries && volumeOf(b) !== undefined ? `, volume ${volumeOf(b)}` : ''}`}
                        accessibilityRole={selecting ? 'checkbox' : 'button'}
                        accessibilityState={selecting ? { checked: selection.has(b.id) } : undefined}
                        accessibilityActions={selecting ? undefined : [{ name: 'select', label: 'Selecionar livro' }, { name: 'manage', label: 'Gerenciar livro' }]}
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
                            <Text variant="caption" weight={700}>Vol. {volumeOf(b)}</Text>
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
    </Screen>
  );
}
