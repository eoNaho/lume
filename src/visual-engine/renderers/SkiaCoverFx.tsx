import React, { memo, useMemo } from 'react';
import {
  Circle,
  Group,
  Line,
  LinearGradient,
  Oval,
  Path,
  Rect,
  Skia,
  rect,
  rrect,
  vec,
} from '@shopify/react-native-skia';
import { fxBudget, generateFx, thin, type CoverEffect, type FxKind } from '@/theme/fx';

export interface SkiaCoverFxProps {
  effect?: CoverEffect;
  kind: FxKind;
  seed: string;
  x?: number;
  y?: number;
  width: number;
  height: number;
  radius?: number;
}

function pointsToSvgPath(points: string): string {
  const parts = points.trim().split(/\s+/);
  if (parts.length < 3) return '';
  return `M ${parts[0]} ${parts
    .slice(1)
    .map((p) => `L ${p}`)
    .join(' ')} Z`;
}

/**
 * Renderizador Skia nativo dos efeitos de desgaste/patina (`CoverEffect`: fosco, papel, VHS)
 * usando o mesmo gerador determinístico de `src/theme/fx.ts`.
 */
export const SkiaCoverFx = memo(function SkiaCoverFx({
  effect = 'none',
  kind,
  seed,
  x = 0,
  y = 0,
  width,
  height,
  radius = 4,
}: SkiaCoverFxProps) {
  const fx = useMemo(() => {
    if (effect === 'none' || width <= 0 || height <= 0) return null;
    const raw = generateFx(effect, kind, width, height, seed);
    return {
      sheen: raw.sheen,
      shapes: thin(raw.shapes, fxBudget(width)),
    };
  }, [effect, kind, width, height, seed]);

  const polyPaths = useMemo(() => {
    if (!fx) return new Map<number, ReturnType<typeof Skia.Path.Make>>();
    const map = new Map<number, ReturnType<typeof Skia.Path.Make>>();
    fx.shapes.forEach((s, idx) => {
      if (s.t === 'poly') {
        const d = pointsToSvgPath(s.points);
        const p = d ? Skia.Path.MakeFromSVGString(d) : null;
        if (p) map.set(idx, p);
      }
    });
    return map;
  }, [fx]);

  const clip = useMemo(() => rrect(rect(x, y, width, height), radius, radius), [x, y, width, height, radius]);

  if (!fx) return null;

  return (
    <Group clip={clip}>
      <Group transform={[{ translateX: x }, { translateY: y }]}>
        {fx.sheen > 0 ? (
          <Rect x={0} y={0} width={width} height={height}>
            <LinearGradient
              start={vec(0, 0)}
              end={vec(width, height)}
              colors={[
                `rgba(255, 255, 255, ${(fx.sheen * 1.1).toFixed(3)})`,
                'rgba(255, 255, 255, 0)',
                `rgba(0, 0, 0, ${(fx.sheen * 0.9).toFixed(3)})`,
              ]}
              positions={[0, 0.48, 1]}
            />
          </Rect>
        ) : null}

        {fx.shapes.map((s, idx) => {
          switch (s.t) {
            case 'circle':
              return <Circle key={idx} cx={s.cx} cy={s.cy} r={s.r} color={s.fill} opacity={s.o} />;
            case 'ellipse':
              return (
                <Oval
                  key={idx}
                  x={s.cx - s.rx}
                  y={s.cy - s.ry}
                  width={s.rx * 2}
                  height={s.ry * 2}
                  color={s.fill}
                  opacity={s.o}
                />
              );
            case 'line':
              return (
                <Line
                  key={idx}
                  p1={vec(s.x1, s.y1)}
                  p2={vec(s.x2, s.y2)}
                  color={s.stroke}
                  opacity={s.o}
                  strokeWidth={s.sw}
                />
              );
            case 'rect':
              return <Rect key={idx} x={s.x} y={s.y} width={s.w} height={s.h} color={s.fill} opacity={s.o} />;
            case 'poly': {
              const p = polyPaths.get(idx);
              return p ? <Path key={idx} path={p} color={s.fill} opacity={s.o} /> : null;
            }
            default:
              return null;
          }
        })}
      </Group>
    </Group>
  );
});
