import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, FlatList, ScrollView, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useLocale, useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useNav, type RouteMap } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL, createCollection, deleteCollection, moveCollection, renameCollection } from '@/domain/actions';
import {
  AUTO_COLLECTION_KINDS,
  deriveAutoCollections,
  type AutoCollectionKind,
} from '@/domain/autoCollections';
import { canMoveCollection, collectionPath, collectionsUnder } from '@/domain/collections';
import type { Book, Collection, Note } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { PromptSheet } from '@/ui/PromptSheet';
import { Reveal, Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { buildBookSpineSpec } from '@/visual-engine/generators/seed';
import { Book3D } from '@/visual-engine/renderers/Book3D';
import { BookSpine } from '@/visual-engine/renderers/BookSpine';
import { ShelfLedge } from '@/visual-engine/renderers/ShelfLedge';
import { toVisualBook } from '@/visual-engine/types';
import { useBooks } from '@/domain/books';
import { AutoCollectionRulesList, autoCollectionLabel, autoKindLabel } from './AutoCollectionsSection';

declare module '@/core/routes' {
  interface RouteMap {
    Collections: { collectionId?: string; mode?: 'collections' };
  }
}

function ShelfGroupCard({
  name,
  books,
  index,
  onPress,
  emptyHint,
  countLabel,
  preview,
}: {
  name: string;
  books: Book[];
  index: number;
  onPress: () => void;
  emptyHint?: string;
  countLabel?: string;
  /** Nomes dos grupos: no lugar das lombadas, que misturariam os grupos. */
  preview?: string;
}) {
  const t = useT();
  const { c, accent, isLight } = useTheme();
  const spines = preview ? [] : books.slice(0, 7).map((b) => buildBookSpineSpec(toVisualBook(b), { minHeight: 108, maxHeight: 136 }));
  const count = countLabel ?? t('library.group.count', { n: books.length });
  return (
    <Reveal i={index}>
      <PressableScale
        pressedScale={0.985}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${count}`}
        onPress={onPress}
        style={{
          backgroundColor: c.surface2,
          borderRadius: 22,
          padding: 16,
          borderWidth: 1,
          borderColor: c.border,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text variant="title" size={16} numberOfLines={1} style={{ flex: 1 }}>{name}</Text>
          <Text variant="small" color="dim">{count}</Text>
        </View>
        {spines.length > 0 ? (
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingHorizontal: 4 }}>
              {spines.map((spec) => (
                <BookSpine key={spec.id} spec={spec} compact />
              ))}
            </View>
            <View style={{ marginTop: -8 }}>
              <ShelfLedge color={index % 2 === 0 ? accent : c.surface3} height={11} isLight={isLight} />
            </View>
          </View>
        ) : preview ? (
          <Text variant="small" color="dim" numberOfLines={2}>{preview}</Text>
        ) : emptyHint ? (
          <Text variant="small" color="dim">{emptyHint}</Text>
        ) : null}
      </PressableScale>
    </Reveal>
  );
}

interface ViewMemory {
  mode: number;
  chip: number;
  collectionId?: string;
  autoKind?: AutoCollectionKind;
  autoId?: string;
}
let lastView: ViewMemory | undefined;

/**
 * Duas formas de olhar a mesma estante:
 *  - Lidos: o histórico de livros terminados, filtrado por ano
 *  - Coleções: as listas que o usuário montou
 * A fileira de lombadas se remonta (com animação) a cada troca de modo, filtro ou livro.
 */
export function CollectionsScreen() {
  const nav = useNav();
  const t = useT();
  const locale = useLocale();
  const { c, accent, isLight } = useTheme();
  const params = useRoute<RouteProp<RouteMap, 'Collections'>>().params;
  const books = useBooks();
  const cols = useDocs<Collection>(COLL.collections);
  const notes = useDocs<Note>(COLL.notes);

  const fromParams = !!(params?.collectionId || params?.mode);
  const start = fromParams ? undefined : lastView;
  const [mode, setMode] = useState(start?.mode ?? (params?.collectionId || params?.mode === 'collections' ? 1 : 0));
  const [chip, setChip] = useState(start?.chip ?? 0);
  const [collectionId, setCollectionId] = useState(start ? start.collectionId : params?.collectionId);
  const [focus, setFocus] = useState(0);
  const [shelfWidth, setShelfWidth] = useState(0);
  const shelfRef = useRef<FlatList<Book>>(null);
  const [prompt, setPrompt] = useState<'new' | 'rename' | null>(null);
  const [moving, setMoving] = useState(false);
  const [autoKind, setAutoKind] = useState<AutoCollectionKind | undefined>(start?.autoKind);
  const [autoId, setAutoId] = useState<string | undefined>(start?.autoId);
  // Lembra onde a pessoa estava: voltar de um livro não zera a navegação.
  useEffect(() => {
    lastView = { mode, chip, collectionId, autoKind, autoId };
  }, [mode, chip, collectionId, autoKind, autoId]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const autoRules = usePrefs((s) => s.prefs.autoCollections);

  const byId = useMemo(() => new Map(cols.map((c) => [c.id, c])), [cols]);
  const selected = collectionId ? byId.get(collectionId) : undefined;
  const path = selected ? collectionPath(byId, selected.id) : [];
  const parent = path.at(-2);
  const subcollections = collectionsUnder(byId, selected?.id).sort((a, b) => a.name.localeCompare(b.name, locale));
  const autos = useMemo(() => deriveAutoCollections(books, autoRules, locale), [books, autoRules, locale]);
  const autoSelected = autoId ? autos.find((g) => g.id === autoId) : undefined;
  const autoOfKind = useMemo(() => autos.filter((g) => g.kind === autoKind), [autos, autoKind]);
  const kindSummaries = useMemo(
    () => AUTO_COLLECTION_KINDS
      .map((kind) => ({ kind, n: autos.filter((g) => g.kind === kind).length }))
      .filter((row) => row.n > 0),
    [autos],
  );

  const finished = useMemo(
    () => books.filter((b) => b.finishedAt).sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)),
    [books],
  );
  const years = useMemo(
    () => ['', ...Array.from(new Set(finished.map((b) => String(new Date(b.finishedAt!).getFullYear()))))],
    [finished],
  );

  const chips = mode === 0 ? years.map((year) => year || t('library.filter.all')) : subcollections.map((l) => l.name);
  const list: Book[] = useMemo(() => {
    if (mode === 0) {
      const y = years[chip] ?? '';
      return !y ? finished : finished.filter((b) => String(new Date(b.finishedAt!).getFullYear()) === y);
    }
    if (autoSelected) {
      return autoSelected.bookIds.map((id) => books.find((b) => b.id === id)).filter((b): b is Book => !!b);
    }
    const ids = selected?.bookIds ?? [];
    return ids.map((id) => books.find((b) => b.id === id)).filter((b): b is Book => !!b);
  }, [mode, chip, years, finished, selected, books, autoSelected]);

  const n = list.length;
  const fp = Math.min(focus, Math.max(n - 1, 0));
  const featured = list[fp];

  useEffect(() => {
    if (shelfWidth > 0 && n > 0) shelfRef.current?.scrollToOffset({ offset: fp * shelfWidth, animated: false });
  }, [fp, shelfWidth, n, mode, chip, selected?.id, autoId]);

  // O botão físico de voltar sobe um nível por vez, em vez de sair da tela.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode !== 1) return false;
      if (autoSelected) { setAutoId(undefined); setFocus(0); return true; }
      if (autoKind) { setAutoKind(undefined); return true; }
      if (selected) { setCollectionId(parent?.id); setFocus(0); return true; }
      return false;
    });
    return () => sub.remove();
  }, [mode, autoSelected, autoKind, selected, parent?.id]);

  const change = (nextMode: number) => {
    setMode(nextMode);
    setFocus(0);
    if (nextMode === 0) {
      setAutoKind(undefined);
      setAutoId(undefined);
    }
  };

  const openCollection = (id?: string) => {
    setAutoKind(undefined);
    setAutoId(undefined);
    setCollectionId(id);
    setFocus(0);
  };

  const openAutoKind = (kind: AutoCollectionKind) => {
    setCollectionId(undefined);
    setAutoId(undefined);
    setAutoKind(kind);
    setFocus(0);
  };

  const openAuto = (id: string) => {
    setCollectionId(undefined);
    setAutoId(id);
    setFocus(0);
  };

  const moveTo = async (parentId?: string) => {
    if (!selected) return;
    try {
      await moveCollection(selected.id, parentId);
      setMoving(false);
    } catch (e) {
      Alert.alert(t('collections.moveFailedTitle'), e instanceof Error ? e.message : t('collections.retryHint'));
    }
  };

  const subtitle = !featured
    ? ''
    : mode === 0
      ? `${featured.genre.toUpperCase()} · ${featured.author.toUpperCase()}`
      : (autoSelected ? autoCollectionLabel(t, autoSelected) : selected?.name ?? '').toUpperCase();
  const subtitle2 = !featured
    ? ''
    : mode === 0
      ? t('collections.readInYear', { year: new Date(featured.finishedAt!).getFullYear() })
      : `${featured.author} · ${t('collections.booksInCollection', { n })}`;

  return (
    <Screen glow="right">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Segmented options={[t('collections.mode.read'), t('collections.mode.collections')]} index={mode} onChange={(i) => change(i)} />
        </View>
        {mode === 1 && !autoKind && !autoSelected ? (
          <View style={{ flexDirection: 'row' }}>
            <IconButton icon="sliders" label={t('collections.auto.rules')} onPress={() => setRulesOpen(true)} />
            <IconButton icon="plus" label={t(selected ? 'collections.newSubcollection' : 'collections.newCollection')} tone="accent" onPress={() => setPrompt('new')} />
          </View>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {mode === 1 && (selected || autoKind) ? (
        <View style={{ gap: 4, marginTop: 14 }}>
          <Button
            label={
              autoSelected ? `← ${autoKindLabel(t, autoSelected.kind)}`
                : autoKind ? t('collections.allCollectionsBack')
                  : parent ? `← ${parent.name}` : t('collections.allCollectionsBack')
            }
            variant="ghost"
            style={{ alignSelf: 'flex-start' }}
            onPress={() => {
              if (autoSelected) { setAutoId(undefined); setFocus(0); return; }
              if (autoKind) { setAutoKind(undefined); return; }
              openCollection(parent?.id);
            }}
          />
          <Text variant="title">
            {autoSelected ? autoCollectionLabel(t, autoSelected) : autoKind ? autoKindLabel(t, autoKind) : selected?.name}
          </Text>
        </View>
      ) : null}

      {chips.length > 0 && !autoKind && !autoSelected ? <Reveal i={1}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 14 }}>
          {chips.map((label, i) => {
            const on = mode === 0 && i === chip;
            return (
              <PressableScale
                key={mode === 0 ? label : subcollections[i].id}
                accessibilityState={mode === 0 ? { selected: on } : undefined}
                onPress={() => {
                  if (mode === 1) openCollection(subcollections[i].id);
                  else {
                    setChip(i);
                    setFocus(0);
                  }
                }}
                style={{
                  paddingHorizontal: 14,
                  height: 44,
                  borderRadius: 22,
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: on ? accent : c.surface3,
                  backgroundColor: on ? accent : 'transparent',
                }}
              >
                <Text variant="small" weight={700} color={on ? c.onAccent : c.text}>{label}</Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      </Reveal> : null}

      {mode === 1 && autoSelected ? (
        <View style={{ marginBottom: 8 }}>
          <Button
            label={t('collections.auto.saveAs')}
            size="sm"
            onPress={() => {
              void createCollection(autoCollectionLabel(t, autoSelected), autoSelected.bookIds)
                .then((created) => {
                  toast.show(t('collections.auto.saved'));
                  openCollection(created.id);
                })
                .catch(() => Alert.alert(t('collections.saveFailed')));
            }}
          />
        </View>
      ) : null}

      {mode === 1 && selected ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
          <Button label={t('collections.rename')} size="sm" onPress={() => setPrompt('rename')} />
          <Button label={t('collections.move')} size="sm" onPress={() => setMoving(true)} />
          <Button
            label={t('collections.deleteCollection')}
            size="sm"
            variant="ghost"
            onPress={() =>
              Alert.alert(t('collections.deleteTitle', { name: selected.name }), t('collections.deleteMessage'), [
                { text: t('common.cancel'), style: 'cancel' },
                {
                  text: t('common.delete'),
                  style: 'destructive',
                  onPress: () => {
                    void deleteCollection(selected)
                      .then(() => openCollection(parent?.id))
                      .catch(() => Alert.alert(t('collections.deleteFailed')));
                  },
                },
              ])
            }
          />
        </View>
      ) : null}

      {mode === 1 && !selected && !autoKind && cols.length === 0 && kindSummaries.length === 0 ? (
        <Text variant="body" color="dim" align="center" style={{ marginVertical: 60 }}>
          {t('collections.emptyCollections')}
        </Text>
      ) : mode === 1 && autoKind && !autoSelected ? (
        autoOfKind.length === 0 ? (
          <Text variant="body" color="dim" align="center" style={{ marginVertical: 60 }}>
            {t('collections.auto.empty')}
          </Text>
        ) : (
          <View style={{ gap: 16, marginTop: 8 }}>
            {autoOfKind.map((col, idx) => {
              const colBooks = col.bookIds.map((id) => books.find((b) => b.id === id)).filter((b): b is Book => !!b);
              return (
                <ShelfGroupCard
                  key={col.id}
                  name={autoCollectionLabel(t, col)}
                  books={colBooks}
                  index={idx}
                  onPress={() => openAuto(col.id)}
                />
              );
            })}
          </View>
        )
      ) : mode === 1 && !selected && !autoKind && (subcollections.length > 0 || kindSummaries.length > 0) ? (
        <View style={{ gap: 16, marginTop: 8 }}>
          {subcollections.map((col, idx) => {
            const colBooks = col.bookIds.map((id) => books.find((b) => b.id === id)).filter((b): b is Book => !!b);
            return (
              <ShelfGroupCard
                key={col.id}
                name={col.name}
                books={colBooks}
                index={idx}
                emptyHint={t('collections.openShelfHint')}
                onPress={() => openCollection(col.id)}
              />
            );
          })}
          {kindSummaries.length ? (
            <View style={{ gap: 8, marginTop: subcollections.length ? 8 : 0 }}>
              <Text variant="label" color="faint">{t('collections.auto.title')}</Text>
              <Text variant="small" color="dim">{t('collections.auto.hint')}</Text>
              {kindSummaries.map((row, idx) => (
                <ShelfGroupCard
                  key={row.kind}
                  name={autoKindLabel(t, row.kind)}
                  books={[]}
                  preview={autos
                    .filter((g) => g.kind === row.kind)
                    .slice(0, 5)
                    .map((g) => autoCollectionLabel(t, g))
                    .join(' · ') + (row.n > 5 ? ` · +${row.n - 5}` : '')}
                  index={idx}
                  countLabel={t('collections.auto.kindCount', { n: row.n })}
                  onPress={() => openAutoKind(row.kind)}
                />
              ))}
            </View>
          ) : null}
        </View>
      ) : !featured ? (
        <Text variant="body" color="dim" align="center" style={{ marginVertical: 60 }}>
          {t(mode === 0 ? 'collections.emptyFinished' : selected ? 'collections.emptyCollection' : 'collections.emptyOpen')}
        </Text>
      ) : (
        <>
          <View style={{ marginTop: 8 }} onLayout={(event) => setShelfWidth(Math.round(event.nativeEvent.layout.width))}>
            {shelfWidth > 0 ? <FlatList
              key={`${mode}-${mode === 0 ? chip : selected?.id ?? autoId ?? ''}`}
              ref={shelfRef}
              horizontal
              pagingEnabled
              data={list}
              keyExtractor={(item) => item.id}
              showsHorizontalScrollIndicator={false}
              getItemLayout={(_, index) => ({ length: shelfWidth, offset: shelfWidth * index, index })}
              onMomentumScrollEnd={(event) => setFocus(Math.max(0, Math.min(n - 1, Math.round(event.nativeEvent.contentOffset.x / shelfWidth))))}
              renderItem={({ item }) => <View style={{ width: shelfWidth, height: 266, alignItems: 'center', justifyContent: 'flex-end' }}>
                <Book3D book={toVisualBook(item)} width={148} rotationDeg={4} />
              </View>}
            /> : null}
            <View style={{ marginTop: -6 }}>
              <ShelfLedge color={accent} height={13} isLight={isLight} />
            </View>
          </View>

          <Reveal i={3} style={{ alignItems: 'center', marginTop: 14 }}>
            <Text variant="headline" size={32} align="center">{featured.title}</Text>
            <Text variant="label" color="accent" style={{ marginTop: 4 }}>{subtitle}</Text>
            <Text variant="small" color="dim" style={{ marginTop: 4 }}>{subtitle2}</Text>
          </Reveal>

          <Reveal
            i={4}
            style={{ flexDirection: 'row', marginTop: 20, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.surface3 }}
          >
            {[
              [t('collections.stat.pages'), String(featured.pages)],
              [t('collections.stat.rating'), `★ ${featured.rating.toFixed(1)}`],
              [t('collections.stat.notes'), String(notes.filter((x) => x.bookId === featured.id).length)],
            ].map(([k, v], i) => (
              <View key={k} style={{ flex: 1, paddingVertical: 14, alignItems: 'center', borderLeftWidth: i ? 1 : 0, borderColor: c.surface3 }}>
                <Text variant="caption" color="dim">{k}</Text>
                <Text variant="body" weight={700} size={16} style={{ marginTop: 4 }}>{v}</Text>
              </View>
            ))}
          </Reveal>

          <Reveal i={5} style={{ marginTop: 18 }}>
            <Button label={t('collections.viewBook')} variant="accent" size="lg" style={{ minWidth: 180, alignSelf: 'center' }} onPress={() => nav.navigate('BookDetail', { bookId: featured.id })} />
          </Reveal>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 20 }}>
            <Button label={t('collections.previous')} style={{ flexShrink: 1 }} onPress={() => setFocus((fp - 1 + n) % n)} />
            <Text variant="small" color="faint" style={{ flexShrink: 0 }}>{fp + 1} / {n}</Text>
            <Button label={t('collections.next')} style={{ flexShrink: 1 }} onPress={() => setFocus((fp + 1) % n)} />
          </View>
          {n > 1 ? <Text variant="caption" color="dim" align="center" style={{ marginTop: 8 }}>{t('collections.swipeBooks')}</Text> : null}
        </>
      )}

      <PromptSheet
        open={prompt !== null}
        title={t(prompt === 'rename' ? 'collections.renameTitle' : selected ? 'collections.newSubcollection' : 'collections.newCollection')}
        initial={prompt === 'rename' ? (selected?.name ?? '') : ''}
        placeholder={t('collections.namePlaceholder')}
        confirmLabel={t(prompt === 'rename' ? 'collections.rename' : 'collections.create')}
        onClose={() => setPrompt(null)}
        onSubmit={(name) => {
          const failed = () => Alert.alert(t('collections.saveFailed'));
          if (prompt === 'rename' && selected) void renameCollection(selected, name).catch(failed);
          if (prompt === 'new') void createCollection(name, [], selected?.id).then((created) => openCollection(created.id)).catch(failed);
          setPrompt(null);
        }}
      />
      <Sheet open={moving && !!selected} title={t('collections.moveTitle')} onClose={() => setMoving(false)}>
        <ScrollView contentContainerStyle={{ gap: 8 }}>
          <Button label={t('collections.allCollections')} onPress={() => void moveTo()} />
          {selected ? cols.filter((collection) => canMoveCollection(byId, selected.id, collection.id)).map((collection) => (
            <PressableScale
              key={collection.id}
              onPress={() => void moveTo(collection.id)}
              style={{ minHeight: 44, justifyContent: 'center', backgroundColor: c.surface2, borderRadius: 16, padding: 12 }}
            >
              <Text variant="small">{collectionPath(byId, collection.id).map((item) => item.name).join(' / ')}</Text>
            </PressableScale>
          )) : null}
        </ScrollView>
      </Sheet>
      <Sheet open={rulesOpen} title={t('collections.auto.rules')} onClose={() => setRulesOpen(false)}>
        <Text variant="small" color="dim" style={{ marginBottom: 12 }}>{t('collections.auto.hint')}</Text>
        <AutoCollectionRulesList />
      </Sheet>
    </Screen>
  );
}
