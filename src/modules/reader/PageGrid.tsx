import { memo, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, View, useWindowDimensions } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';

const COLUMNS = 3;
const GAP = 10;

/** Miniatura que só carrega a imagem quando aparece na lista. */
const Thumb = memo(function Thumb({ page, total, width, current, load, onPress }: {
  page: number;
  total: number;
  width: number;
  current: boolean;
  load: (page: number) => Promise<string>;
  onPress: (page: number) => void;
}) {
  const t = useT();
  const { c, accent } = useTheme();
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    load(page).then((u) => alive && setUri(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [page, load]);
  const height = Math.round(width * 1.5);
  return (
    <PressableScale
      accessibilityLabel={t('reader.comic.pageOfTotal', { page, total })}
      accessibilityState={{ selected: current }}
      onPress={() => onPress(page)}
      style={{ width, gap: 4, alignItems: 'center' }}
    >
      <View style={{ width, height, borderRadius: 8, overflow: 'hidden', backgroundColor: c.surface2, borderWidth: current ? 2 : 0, borderColor: accent, alignItems: 'center', justifyContent: 'center' }}>
        {uri ? (
          // resizeMethod "resize": o Android reduz a imagem antes de desenhar (páginas de quadrinho são grandes)
          <Image source={{ uri }} resizeMode="cover" resizeMethod="resize" style={{ width, height }} />
        ) : (
          <ActivityIndicator color={c.dim} />
        )}
      </View>
      <Text variant="caption" color={current ? 'accent' : 'dim'} weight={current ? 700 : 500}>{page}</Text>
    </PressableScale>
  );
});

/** Grade de páginas do quadrinho: toque numa miniatura para ir à página. */
export function PageGrid({ total, current, load, onPick }: { total: number; current: number; load: (page: number) => Promise<string>; onPick: (page: number) => void }) {
  const { width } = useWindowDimensions();
  // a folha tem uns 20 px de margem de cada lado
  const cell = Math.floor((Math.min(width, 600) - 40 - GAP * (COLUMNS - 1)) / COLUMNS);
  const pages = Array.from({ length: total }, (_, i) => i + 1);
  return (
    <FlatList
      data={pages}
      keyExtractor={(p) => String(p)}
      numColumns={COLUMNS}
      style={{ maxHeight: 420 }}
      columnWrapperStyle={{ gap: GAP }}
      contentContainerStyle={{ gap: GAP, paddingBottom: 8 }}
      initialNumToRender={9}
      windowSize={5}
      initialScrollIndex={Math.max(0, Math.floor((current - 1) / COLUMNS) * COLUMNS)}
      getItemLayout={(_, index) => {
        const rowHeight = Math.round(cell * 1.5) + 4 + 16 + GAP;
        return { length: rowHeight, offset: rowHeight * Math.floor(index / COLUMNS), index };
      }}
      renderItem={({ item }) => <Thumb page={item} total={total} width={cell} current={item === current} load={load} onPress={onPick} />}
    />
  );
}
