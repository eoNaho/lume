import React, { memo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import {
  Canvas,
  Line,
  LinearGradient,
  RoundedRect,
  Shadow,
  vec,
} from '@shopify/react-native-skia';
import { mix } from '@/theme/packs';
import { VISUAL_TOKENS } from '../tokens';

export interface ShelfLedgeProps {
  /** Cor base da prateleira (derivada do tema ou acento). */
  color: string;
  /** Altura visual da face da prateleira em dp. */
  height?: number;
  /** Tema claro ajusta a intensidade da luz superior e da sombra inferior. */
  isLight?: boolean;
}

/**
 * Prateleira física reutilizável em Skia:
 * desenha aresta superior iluminada, face com gradiente de profundidade,
 * vinco sutil de espessura e sombra projetada abaixo.
 */
export const ShelfLedge = memo(function ShelfLedge({
  color,
  height = 18,
  isLight = false,
}: ShelfLedgeProps) {
  const [width, setWidth] = useState(0);
  const shadowPad = 10;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== width) setWidth(w);
  };

  const topHighlight = mix(color, '#FFFFFF', isLight ? 0.28 : 0.2);
  const midFace = color;
  const bottomEdge = mix(color, '#000000', isLight ? 0.24 : 0.45);
  const r = VISUAL_TOKENS.radius.shelf + 2;

  return (
    <View onLayout={onLayout} pointerEvents="none" style={{ height: height + shadowPad }}>
      {width > 0 ? (
        <Canvas style={{ width, height: height + shadowPad }}>
          {/* Face principal da prateleira com profundidade e sombra inferior */}
          <RoundedRect x={0} y={1} width={width} height={height} r={r} color={midFace}>
            <Shadow dx={0} dy={5} blur={7} color={isLight ? 'rgba(26,24,22,0.28)' : 'rgba(0,0,0,0.78)'} />
            <LinearGradient
              start={vec(0, 1)}
              end={vec(0, 1 + height)}
              colors={[topHighlight, midFace, bottomEdge]}
              positions={[0, 0.32, 1]}
            />
          </RoundedRect>

          {/* Aresta superior iluminada */}
          <Line
            p1={vec(6, 1.5)}
            p2={vec(width - 6, 1.5)}
            color={isLight ? 'rgba(255,255,255,0.45)' : 'rgba(255,248,240,0.22)'}
            strokeWidth={1}
          />

          {/* Linha de dobra frontal dando espessura física à prateleira */}
          <Line
            p1={vec(4, Math.round(height * 0.42))}
            p2={vec(width - 4, Math.round(height * 0.42))}
            color={isLight ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.28)'}
            strokeWidth={0.8}
          />
        </Canvas>
      ) : null}
    </View>
  );
});
