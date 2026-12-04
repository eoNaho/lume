import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, View, useWindowDimensions, type ListViewToken } from 'react-native';
import { stripHeight } from '@/data/books/webtoon';
import type { ReaderTheme } from '@/theme/tokens';

type Size = { width: number; height: number };

/** Uma página da tira: carrega quando aparece, mede a imagem e ocupa a largura toda, sem espaço entre páginas. */
const Strip = memo(function Strip({ index, width, size, load, onSize, onTap, label, theme }: {
  index: number;
  width: number;
  size: Size | undefined;
  load: (i: number) => Promise<string>;
  onSize: (i: number, s: Size) => void;
  onTap: () => void;
  label: string;
  theme: ReaderTheme;
}) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    load(index)
      .then((u) => {
        if (!alive) return;
        setUri(u);
        if (!size) Image.getSize(u, (w, h) => onSize(index, { width: w, height: h }), () => {});
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [index, load, size, onSize]);
  const height = stripHeight(width, size);
  return (
    <Pressable onPress={onTap} accessibilityLabel={label} style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      {uri ? (
        // resizeMethod "resize": tiras de webtoon são enormes; o Android reduz antes de desenhar
        <Image source={{ uri }} resizeMode="stretch" resizeMethod="resize" style={{ width, height }} />
      ) : (
        <ActivityIndicator color={theme.sub} />
      )}
    </Pressable>
  );
});

export interface WebtoonHandle {
  /** Rola uma tela para a frente (1) ou para trás (-1): teclas de volume e "virar página". */
  scrollBy: (dir: 1 | -1) => void;
  goTo: (page: number) => void;
}

/**
 * Leitura em rolagem vertical contínua (webtoon, manhwa): as páginas emendadas, na largura da tela.
 * Avisa a página que está no topo da tela para o progresso.
 */
export const WebtoonView = forwardRef<WebtoonHandle, {
  count: number;
  initialPage: number;
  load: (i: number) => Promise<string>;
  onPage: (page: number) => void;
  onTap: () => void;
  pageLabel: (page: number) => string;
  theme: ReaderTheme;
}>(function WebtoonView({ count, initialPage, load, onPage, onTap, pageLabel, theme }, ref) {
  const { width, height } = useWindowDimensions();
  const [sizes, setSizes] = useState<Record<number, Size>>({});
  const list = useRef<FlatList<number>>(null);
  const offset = useRef(0);
  const positioned = useRef(false);
  const data = useMemo(() => Array.from({ length: count }, (_, i) => i), [count]);
  const onSize = useCallback((i: number, s: Size) => setSizes((prev) => (prev[i] ? prev : { ...prev, [i]: s })), []);
  const report = useRef(onPage);
  report.current = onPage;

  // altura de cada página (medida ou estimada) para pular direto para qualquer uma
  const layout = useMemo(() => {
    const offsets: number[] = [];
    let y = 0;
    for (let i = 0; i < count; i++) {
      offsets.push(y);
      y += stripHeight(width, sizes[i]);
    }
    return offsets;
  }, [count, width, sizes]);

  useImperativeHandle(ref, () => ({
    scrollBy: (dir) => list.current?.scrollToOffset({ offset: Math.max(0, offset.current + dir * height * 0.85), animated: true }),
    goTo: (page) => list.current?.scrollToOffset({ offset: layout[Math.max(0, Math.min(count - 1, page - 1))] ?? 0, animated: false }),
  }), [height, layout, count]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const top = viewableItems.find((v) => v.isViewable)?.index;
    if (typeof top === 'number') report.current(top + 1);
  }).current;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <FlatList
        ref={list}
        data={data}
        keyExtractor={(i) => String(i)}
        renderItem={({ item }) => (
          <Strip index={item} width={width} size={sizes[item]} load={load} onSize={onSize} onTap={onTap} label={pageLabel(item + 1)} theme={theme} />
        )}
        getItemLayout={(_, i) => ({ length: stripHeight(width, sizes[i]), offset: layout[i] ?? 0, index: i })}
        onLayout={() => {
          // volta para onde a pessoa parou (uma vez só)
          if (positioned.current) return;
          positioned.current = true;
          const start = Math.max(0, Math.min(count - 1, initialPage - 1));
          if (start > 0) list.current?.scrollToOffset({ offset: layout[start] ?? 0, animated: false });
        }}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={64}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 30 }}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        removeClippedSubviews
        // páginas acima terminam de carregar e mudam de altura: o que está na tela não pode pular
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
});
