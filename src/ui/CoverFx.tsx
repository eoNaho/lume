import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, Line, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { fxBudget, generateFx, thin, type CoverEffect, type FxKind } from '@/theme/fx';
import { useAfterInteractions } from './useAfterInteractions';

interface Props {
  effect: CoverEffect;
  /** Id do livro: define onde ficam os riscos (sempre os mesmos). */
  seed: string;
  width: number;
  height: number;
  kind?: FxKind;
  radius?: number;
}

/** Camada de desgaste por cima da capa ou lombada. Não recebe toque. */
export function CoverFx({ effect, seed, width, height, kind = 'cover', radius = 0 }: Props) {
  const fx = useMemo(() => {
    const full = generateFx(effect, kind, width, height, seed);
    return { ...full, shapes: thin(full.shapes, fxBudget(width)) };
  }, [effect, kind, width, height, seed]);
  // o desgaste é enfeite: entra depois que a tela terminou de animar, em vez de competir com a transição
  const ready = useAfterInteractions();
  if (effect === 'none' || !ready) return null;
  const gid = `sheen-${seed}-${kind}`;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width, height, borderRadius: radius, overflow: 'hidden' }}>
      <Svg width={width} height={height}>
        {fx.sheen > 0 ? (
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="0.42" stopColor="#FFFFFF" stopOpacity={fx.sheen} />
              <Stop offset="0.58" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="1" stopColor="#000000" stopOpacity={fx.sheen * 0.7} />
            </LinearGradient>
          </Defs>
        ) : null}
        {fx.shapes.map((s, i) => {
          switch (s.t) {
            case 'circle':
              return <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill={s.fill} opacity={s.o} />;
            case 'ellipse':
              return <Ellipse key={i} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={s.fill} opacity={s.o} />;
            case 'line':
              return <Line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.stroke} strokeWidth={s.sw} opacity={s.o} strokeLinecap="round" />;
            case 'rect':
              return <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} fill={s.fill} opacity={s.o} />;
            case 'poly':
              return <Polygon key={i} points={s.points} fill={s.fill} opacity={s.o} />;
          }
        })}
        {fx.sheen > 0 ? <Rect x={0} y={0} width={width} height={height} fill={`url(#${gid})`} /> : null}
      </Svg>
    </View>
  );
}
