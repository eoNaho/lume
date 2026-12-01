import React, { useState } from 'react';
import { FlatList, ScrollView, View, type LayoutChangeEvent } from 'react-native';
import {
  Canvas,
  Line,
  LinearGradient,
  RoundedRect,
  Shadow,
  vec,
} from '@shopify/react-native-skia';
import { VISUAL_TOKENS } from '../tokens';
import type { SpineSpec } from '../types';
import { BookSpine, type BookSpineProps } from './BookSpine';

export interface BookshelfProps {
  spines: readonly SpineSpec[];
  selectedId?: string | null;
  onSelect?: (spec: SpineSpec) => void;
  /** Cor base da prateleira (respeita tema claro/escuro). */
  shelfTopColor?: string;
  shelfFaceColor?: string;
  /** Renderizador opcional de camada de material/shader para cada lombada. */
  renderSpineMaterial?: (
    spec: SpineSpec,
    bounds: { x: number; y: number; width: number; height: number; r: number },
  ) => React.ReactNode;
  /** Espaço entre lombadas em dp. */
  gap?: number;
  /** Margem horizontal interna da rolagem. */
  horizontalPadding?: number;
  /** Se true, renderiza prateleira física contínua abaixo dos pés dos livros. */
  showShelf?: boolean;
  compact?: boolean;
  /** Rótulo de acessibilidade do grupo de lombadas. */
  accessibilityLabel?: string;
}

const SHELF_H = VISUAL_TOKENS.metrics.shelfHeight;
const SHELF_SHADOW_SPACE = 10;

/**
 * Prateleira editorial horizontal: alinha TODAS as lombadas pelo pé (`alignItems: 'flex-end'`),
 * acomoda elevação na seleção sem recorte e desenha a prateleira física com linha superior
 * iluminada e face inferior escura logo à frente da base.
 * Usa ScrollView para listas pequenas (ex: 7 gêneros) e FlatList virtualizada para listas longas.
 */
export function Bookshelf({
  spines,
  selectedId,
  onSelect,
  shelfTopColor = VISUAL_TOKENS.colors.shelfTop,
  shelfFaceColor = VISUAL_TOKENS.colors.shelfFace,
  renderSpineMaterial,
  gap = 2,
  horizontalPadding = 4,
  showShelf = true,
  compact = false,
  accessibilityLabel = 'Prateleira de lombadas',
}: BookshelfProps) {
  const [shelfWidth, setShelfWidth] = useState(0);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== shelfWidth) setShelfWidth(w);
  };

  const renderItem = (spec: SpineSpec) => {
    const isSelected = selectedId != null && (selectedId === spec.id || selectedId === spec.genreId);
    const materialRenderer: BookSpineProps['renderMaterial'] = renderSpineMaterial
      ? (bounds) => renderSpineMaterial(spec, bounds)
      : undefined;
    return (
      <BookSpine
        key={spec.id}
        spec={spec}
        selected={isSelected}
        compact={compact}
        renderMaterial={materialRenderer}
        onPress={onSelect ? () => onSelect(spec) : undefined}
      />
    );
  };

  const useVirtualized = spines.length > 20;

  return (
    <View onLayout={onLayout} accessibilityLabel={accessibilityLabel}>
      {useVirtualized ? (
        <FlatList
          horizontal
          data={spines}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          initialNumToRender={10}
          windowSize={5}
          contentContainerStyle={{
            alignItems: 'flex-end',
            paddingTop: 14,
            paddingHorizontal: horizontalPadding,
            gap,
          }}
          renderItem={({ item }) => renderItem(item)}
        />
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            alignItems: 'flex-end',
            paddingTop: 14,
            paddingHorizontal: horizontalPadding,
            gap,
          }}
        >
          {spines.map(renderItem)}
        </ScrollView>
      )}

      {showShelf && shelfWidth > 0 ? (
        <View pointerEvents="none" style={{ marginTop: -8, height: SHELF_H + SHELF_SHADOW_SPACE }}>
          <Canvas style={{ width: shelfWidth, height: SHELF_H + SHELF_SHADOW_SPACE }}>
            {/* Face frontal da prateleira com profundidade e sombra inferior */}
            <RoundedRect
              x={0}
              y={1}
              width={shelfWidth}
              height={SHELF_H}
              r={VISUAL_TOKENS.radius.shelf}
              color={shelfFaceColor}
            >
              <Shadow dx={0} dy={5} blur={7} color="#000000BB" />
              <LinearGradient
                start={vec(0, 1)}
                end={vec(0, 1 + SHELF_H)}
                colors={[shelfTopColor, shelfFaceColor, '#0D0C0E']}
                positions={[0, 0.42, 1]}
              />
            </RoundedRect>
            {/* Linha superior iluminada (aresta que recebe luz de cima) */}
            <Line
              p1={vec(4, 1.5)}
              p2={vec(shelfWidth - 4, 1.5)}
              color="rgba(255, 248, 240, 0.20)"
              strokeWidth={1}
            />
          </Canvas>
        </View>
      ) : null}
    </View>
  );
}
