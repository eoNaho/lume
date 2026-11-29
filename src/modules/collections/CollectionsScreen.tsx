import { useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import Animated from 'react-native-reanimated';
import { usePrefs } from '@/core/prefs';
import { useNav, type RouteMap } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL, createCollection, deleteCollection, renameCollection } from '@/domain/actions';
import type { Book, Collection, Note } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { CoverFx } from '@/ui/CoverFx';
import { PressableScale } from '@/ui/Pressable';
import { PromptSheet } from '@/ui/PromptSheet';
import { Reveal, Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { FlipIn, slideIn } from '@/ui/motion';

declare module '@/core/routes' {
  interface RouteMap {
    Collections: { collectionId?: string };
  }
}

const hash = (id: string) => Array.from(id).reduce((a, ch) => a + ch.charCodeAt(0), 0);

interface Spine {
  book: Book;
  pos: number;
  dist: number;
}

/**
 * Duas formas de olhar a mesma estante:
 *  - Lidos: o histórico de livros terminados, filtrado por ano
 *  - Coleções: as listas que o usuário montou
 * A fileira de lombadas se remonta (com animação) a cada troca de modo, filtro ou livro.
 */
export function CollectionsScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const coverEffect = usePrefs((s) => s.prefs.coverEffect);
  const params = useRoute<RouteProp<RouteMap, 'Collections'>>().params;
  const books = useDocs<Book>(COLL.books);
  const cols = useDocs<Collection>(COLL.collections);
  const notes = useDocs<Note>(COLL.notes);

  const startCol = params?.collectionId ? cols.findIndex((l) => l.id === params.collectionId) : -1;
  const [mode, setMode] = useState(startCol >= 0 ? 1 : 0);
  const [chip, setChip] = useState(Math.max(startCol, 0));
  const [focus, setFocus] = useState(0);
  const [prompt, setPrompt] = useState<'new' | 'rename' | null>(null);

  const finished = useMemo(
    () => books.filter((b) => b.finishedAt).sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)),
    [books],
  );
  const years = useMemo(
    () => ['Todos', ...Array.from(new Set(finished.map((b) => String(new Date(b.finishedAt!).getFullYear()))))],
    [finished],
  );

  const chips = mode === 0 ? years : cols.map((l) => `${l.name} · ${l.bookIds.length}`);
  const list: Book[] = useMemo(() => {
    if (mode === 0) {
      const y = years[chip] ?? 'Todos';
      return y === 'Todos' ? finished : finished.filter((b) => String(new Date(b.finishedAt!).getFullYear()) === y);
    }
    const ids = cols[chip]?.bookIds ?? [];
    return ids.map((id) => books.find((b) => b.id === id)).filter((b): b is Book => !!b);
  }, [mode, chip, years, finished, cols, books]);

  const n = list.length;
  const fp = Math.min(focus, Math.max(n - 1, 0));
  const featured = list[fp];

  const rightN = Math.min(3, Math.ceil(Math.max(n - 1, 0) / 2));
  const leftN = Math.min(3, Math.max(n - 1, 0) - rightN);
  const left: Spine[] = [];
  const right: Spine[] = [];
  for (let k = leftN; k >= 1; k--) left.push({ book: list[(fp - k + n) % n], pos: (fp - k + n) % n, dist: k });
  for (let k = 1; k <= rightN; k++) right.push({ book: list[(fp + k) % n], pos: (fp + k) % n, dist: k });

  const change = (nextMode: number, nextChip = 0) => {
    setMode(nextMode);
    setChip(nextChip);
    setFocus(0);
  };

  const subtitle = !featured
    ? ''
    : mode === 0
      ? `${featured.genre.toUpperCase()} · ${featured.author.toUpperCase()}`
      : (cols[chip]?.name ?? '').toUpperCase();
  const subtitle2 = !featured
    ? ''
    : mode === 0
      ? `Lido em ${new Date(featured.finishedAt!).getFullYear()}`
      : `${featured.author} · ${n} livros na coleção`;

  const renderSpine = (s: Spine, side: -1 | 1) => {
    const h = 196 + (hash(s.book.id) % 44);
    const w = 30 + (hash(s.book.id) % 12);
    return (
      <Animated.View key={s.book.id} entering={slideIn(side * 50, 60 + s.dist * 45)}>
        <PressableScale
          pressedScale={0.96}
          accessibilityLabel={`Trazer ${s.book.title} para o centro`}
          onPress={() => setFocus(s.pos)}
          style={{
            width: w,
            height: h,
            borderRadius: 4,
            backgroundColor: s.book.cover.bg,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.08)',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'visible',
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              width: h - 24,
              textAlign: 'center',
              transform: [{ rotate: '-90deg' }],
              color: s.book.cover.fg,
              fontSize: 11,
              letterSpacing: 0.8,
              textTransform: 'uppercase',
            }}
            weight={800}
          >
            {s.book.title}
          </Text>
          <CoverFx effect={coverEffect} kind="spine" seed={s.book.id} width={w} height={h} radius={4} />
        </PressableScale>
      </Animated.View>
    );
  };

  return (
    <Screen glow="right">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="arrowLeft" label="Voltar" onPress={() => nav.goBack()} />
        <Segmented options={['Lidos', 'Coleções']} index={mode} onChange={(i) => change(i)} />
        {mode === 1 ? (
          <IconButton icon="plus" label="Nova coleção" tone="accent" onPress={() => setPrompt('new')} />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      <Reveal i={1}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 18 }}>
          {chips.map((label, i) => {
            const on = i === chip;
            return (
              <PressableScale
                key={label}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  setChip(i);
                  setFocus(0);
                }}
                style={{
                  paddingHorizontal: 14,
                  height: 38,
                  borderRadius: 19,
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
      </Reveal>

      {mode === 1 && cols[chip] ? (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
          <Button label="Renomear" size="sm" onPress={() => setPrompt('rename')} />
          <Button
            label="Excluir coleção"
            size="sm"
            variant="ghost"
            onPress={() =>
              Alert.alert(`Excluir "${cols[chip].name}"?`, 'Os livros continuam na estante; só a lista some.', [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Excluir',
                  style: 'destructive',
                  onPress: () => {
                    void deleteCollection(cols[chip]);
                    setChip(0);
                    setFocus(0);
                  },
                },
              ])
            }
          />
        </View>
      ) : null}

      {mode === 1 && cols.length === 0 ? (
        <Text variant="body" color="dim" align="center" style={{ marginVertical: 60 }}>
          Nenhuma coleção ainda. Toque em + para criar a primeira.
        </Text>
      ) : !featured ? (
        <Text variant="body" color="dim" align="center" style={{ marginVertical: 60 }}>
          {mode === 0 ? 'Você ainda não terminou nenhum livro.' : 'Esta coleção está vazia. Abra um livro e use "Coleções" para adicioná-lo.'}
        </Text>
      ) : (
        <>
          {/* `key` remonta a fileira inteira, e com isso todas as entradas animadas rodam de novo. */}
          <View
            key={`${mode}-${chip}-${fp}`}
            style={{ height: 270, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 8 }}
          >
            {left.map((s) => renderSpine(s, -1))}
            <View style={{ width: 156, height: 234, marginHorizontal: 14 }}>
              <View
                pointerEvents="none"
                style={{ position: 'absolute', inset: 0, backgroundColor: accent, borderRadius: 8, transform: [{ translateX: 16 }, { rotate: '4deg' }], overflow: 'hidden' }}
              >
                <CoverFx effect={coverEffect} seed={`${featured.id}-sleeve`} width={156} height={234} radius={8} />
              </View>
              <View
                pointerEvents="none"
                style={{ position: 'absolute', inset: 0, backgroundColor: c.surface3, borderRadius: 8, transform: [{ translateX: 8 }, { rotate: '2deg' }], overflow: 'hidden' }}
              >
                <CoverFx effect={coverEffect} seed={`${featured.id}-back`} width={156} height={234} radius={8} />
              </View>
              <FlipIn>
                <Cover cover={featured.cover} thumb={featured.thumb} title={featured.title} author={featured.author} width={156} />
              </FlipIn>
            </View>
            {right.map((s) => renderSpine(s, 1))}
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
              ['Páginas', String(featured.pages)],
              ['Nota', `★ ${featured.rating.toFixed(1)}`],
              ['Notas', String(notes.filter((x) => x.bookId === featured.id).length)],
            ].map(([k, v], i) => (
              <View key={k} style={{ flex: 1, paddingVertical: 14, alignItems: 'center', borderLeftWidth: i ? 1 : 0, borderColor: c.surface3 }}>
                <Text variant="caption" color="dim">{k}</Text>
                <Text variant="body" weight={700} size={16} style={{ marginTop: 4 }}>{v}</Text>
              </View>
            ))}
          </Reveal>

          <Reveal i={5} style={{ marginTop: 18 }}>
            <Button label="Ver livro" variant="accent" size="lg" onPress={() => nav.navigate('BookDetail', { bookId: featured.id })} />
          </Reveal>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20 }}>
            <Button label="← anterior" onPress={() => setFocus((fp - 1 + n) % n)} />
            <Text variant="small" color="faint">{fp + 1} / {n}</Text>
            <Button label="próximo →" onPress={() => setFocus((fp + 1) % n)} />
          </View>
        </>
      )}

      <PromptSheet
        open={prompt !== null}
        title={prompt === 'rename' ? 'Renomear coleção' : 'Nova coleção'}
        initial={prompt === 'rename' ? (cols[chip]?.name ?? '') : ''}
        placeholder="Nome da coleção"
        confirmLabel={prompt === 'rename' ? 'Renomear' : 'Criar'}
        onClose={() => setPrompt(null)}
        onSubmit={(name) => {
          if (prompt === 'rename' && cols[chip]) void renameCollection(cols[chip], name);
          else void createCollection(name).then(() => setChip(cols.length));
          setPrompt(null);
        }}
      />
    </Screen>
  );
}
