import React, { memo, useMemo } from 'react';
import { PanResponder, View } from 'react-native';
import {
  ReduceMotion,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import {
  BlurMask,
  Canvas,
  Group,
  Line,
  LinearGradient,
  Path,
  RoundedRect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { usePrefs } from '@/core/prefs';
import type { CoverEffect } from '@/theme/fx';
import { bookGeometry, degToRad } from '../generators/geometry';
import { thickness } from '../generators/seed';
import { VISUAL_TOKENS } from '../tokens';
import type { Book3DSpec, VisualBook } from '../types';
import { BookCoverNodes } from './BookCover';
import { SkiaCoverFx } from './SkiaCoverFx';

export interface Book3DNodesProps {
  spec: Book3DSpec;
  /** Origem (canto superior esquerdo do livro antes da rotação). */
  x?: number;
  y?: number;
  /** Se false, oculta a sombra de contato (ex.: quando o banner desenha sombra própria). */
  showShadow?: boolean;
  /** Patina/desgaste procedural aplicado sobre a capa frontal. */
  coverEffect?: CoverEffect;
  /** Inclinação interativa horizontal [-1, 1] (Reanimated SharedValue). */
  tiltX?: SharedValue<number>;
  /** Inclinação interativa vertical [-1, 1] (Reanimated SharedValue). */
  tiltY?: SharedValue<number>;
  /** Renderizador opcional de camada de material para o fallback da capa (Etapa 3). */
  renderMaterial?: (bounds: { x: number; y: number; width: number; height: number; r: number }) => React.ReactNode;
}

/**
 * Nós Skia puros do livro em 2.5D:
 * ordem estrita de profundidade — sombra → contracapa → bloco de páginas → capa frontal → patina → luz e charneira.
 * Todas as superfícies compartilham o mesmo Group e sistema de coordenadas.
 */
export const Book3DNodes = memo(function Book3DNodes({
  spec,
  x = 0,
  y = 0,
  showShadow = true,
  coverEffect = 'none',
  tiltX,
  tiltY,
  renderMaterial,
}: Book3DNodesProps) {
  const { book, width: w, height: h, thickness: d, rotationDeg, light } = spec;

  const geom = useMemo(() => bookGeometry(w, h, d), [w, h, d]);
  const backSkPath = useMemo(() => Skia.Path.MakeFromSVGString(geom.backPath) ?? Skia.Path.Make(), [geom.backPath]);
  const pagesSkPath = useMemo(() => Skia.Path.MakeFromSVGString(geom.pagesPath) ?? Skia.Path.Make(), [geom.pagesPath]);
  const topPagesSkPath = useMemo(
    () => Skia.Path.MakeFromSVGString(geom.topPagesPath) ?? Skia.Path.Make(),
    [geom.topPagesPath],
  );

  const angleRad = degToRad(rotationDeg);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.min(5, Math.max(3, Math.round(w * 0.032)));

  const backCoverColor = '#0D1014';

  const bookTransform = useDerivedValue(() => {
    'worklet';
    const tx = tiltX ? tiltX.get() : 0;
    const ty = tiltY ? tiltY.get() : 0;
    const lift = Math.min(1, Math.abs(tx) + Math.abs(ty));
    return [
      { translateX: tx * 5 },
      { translateY: ty * 4 - lift * 2 },
      { rotate: angleRad + tx * 0.085 },
      { skewY: ty * 0.035 },
      { scale: 1 + lift * 0.025 },
    ];
  });

  const shadowTransform = useDerivedValue(() => {
    'worklet';
    const tx = tiltX ? tiltX.get() : 0;
    const ty = tiltY ? tiltY.get() : 0;
    return [
      { translateX: 6 - tx * 7 },
      { translateY: 12 - ty * 5 },
      { rotate: angleRad + tx * 0.06 },
    ];
  });

  const sheenStart = useDerivedValue(() => {
    'worklet';
    const tx = tiltX ? tiltX.get() : 0;
    const ty = tiltY ? tiltY.get() : 0;
    return { x: tx * w * 0.45, y: ty * h * 0.35 };
  });

  const sheenEnd = useDerivedValue(() => {
    'worklet';
    const tx = tiltX ? tiltX.get() : 0;
    const ty = tiltY ? tiltY.get() : 0;
    return { x: w + tx * w * 0.45, y: h + ty * h * 0.35 };
  });

  const isDynamic = Boolean(tiltX && tiltY);
  const staticBookTransform = useMemo(() => [{ rotate: angleRad }], [angleRad]);
  const staticShadowTransform = useMemo(
    () => [{ translateX: 6 }, { translateY: 12 }, { rotate: angleRad }],
    [angleRad],
  );
  const staticSheenStart = useMemo(() => vec(0, 0), []);
  const staticSheenEnd = useMemo(() => vec(w, h), [w, h]);

  return (
    <Group>
      {/* 1. Sombra de contato projetada separadamente abaixo do livro */}
      {showShadow && (
        <Group origin={vec(cx, cy)} transform={isDynamic ? shadowTransform : staticShadowTransform}>
          <RoundedRect
            x={x + 2}
            y={y + 4}
            width={w + geom.dx * 0.85}
            height={h}
            r={r + 2}
            color={`rgba(0, 0, 0, ${Math.min(0.75, Math.max(0.32, light.intensity * 0.62))})`}
          >
            <BlurMask blur={12} style="normal" />
          </RoundedRect>
        </Group>
      )}

      {/* 2. Conjunto 2.5D unificado no mesmo Group e rotação em radianos */}
      <Group origin={vec(cx, cy)} transform={isDynamic ? bookTransform : staticBookTransform}>
        <Group transform={[{ translateX: x }, { translateY: y }]}>
          {/* 2a. Contracapa (atrás do bloco de páginas) */}
          <Path path={backSkPath} color={backCoverColor} />

          {/* 2b. Topo das páginas */}
          <Path path={topPagesSkPath} color={VISUAL_TOKENS.colors.paperShadow}>
            <LinearGradient
              start={vec(0, geom.dy)}
              end={vec(w, 0)}
              colors={['#9E9382', '#C5B9A5', '#968B79']}
              positions={[0, 0.55, 1]}
            />
          </Path>

          {/* 2c. Bloco lateral de páginas creme com gradiente + linhas finas de folhas */}
          <Group clip={pagesSkPath}>
            <Path path={pagesSkPath} color={VISUAL_TOKENS.colors.paperEdge}>
              <LinearGradient
                start={vec(w, 0)}
                end={vec(w + geom.dx, 0)}
                colors={['#C6BAA5', '#EFE7D8', '#DFD5C3', '#B5A994']}
                positions={[0, 0.25, 0.72, 1]}
              />
            </Path>
            {geom.pageLines.map((ln, idx) => (
              <Line
                key={idx}
                p1={vec(ln.x1, ln.y1)}
                p2={vec(ln.x2, ln.y2)}
                color="rgba(82, 68, 52, 0.24)"
                strokeWidth={0.65}
              />
            ))}
            <Path path={pagesSkPath}>
              <LinearGradient
                start={vec(w, 0)}
                end={vec(w, h)}
                colors={['rgba(0,0,0,0.22)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.28)']}
                positions={[0, 0.2, 1]}
              />
            </Path>
          </Group>

          {/* Borda fina escura da contracapa à direita das páginas */}
          <Line
            p1={vec(w + geom.dx, geom.dy)}
            p2={vec(w + geom.dx, h + geom.dy)}
            color="rgba(255, 255, 255, 0.14)"
            strokeWidth={0.75}
          />

          {/* 2d. Capa frontal (capa real via useSkiaCoverImage ou fallback tipográfico) */}
          <BookCoverNodes
            book={book}
            x={0}
            y={0}
            width={w}
            height={h}
            radius={r}
            material={spec.material}
            renderFallbackMaterial={renderMaterial}
          />

          {/* 2d-bis. Desgaste/patina procedural unificado (`CoverEffect`) */}
          {coverEffect !== 'none' ? (
            <SkiaCoverFx
              effect={coverEffect}
              kind="cover"
              seed={book.id}
              x={0}
              y={0}
              width={w}
              height={h}
              radius={r}
            />
          ) : null}

          {/* 2e. Iluminação direcional / reflexo especular (acompanha gesto quando interativo) */}
          <RoundedRect x={0} y={0} width={w} height={h} r={r}>
            <LinearGradient
              start={isDynamic ? sheenStart : staticSheenStart}
              end={isDynamic ? sheenEnd : staticSheenEnd}
              colors={[
                `rgba(255, 250, 242, ${(light.intensity * 0.16).toFixed(3)})`,
                'rgba(255, 255, 255, 0)',
                'rgba(0, 0, 0, 0.15)',
              ]}
              positions={[0, 0.38, 1]}
            />
          </RoundedRect>

          {/* 2f. Charneira (sulco da dobra da capa dura + highlight fino) */}
          <Line
            p1={vec(geom.hingeX, 1)}
            p2={vec(geom.hingeX, h - 1)}
            color="rgba(0, 0, 0, 0.38)"
            strokeWidth={1.1}
          />
          <Line
            p1={vec(geom.hingeX + 1.2, 1)}
            p2={vec(geom.hingeX + 1.2, h - 1)}
            color="rgba(255, 250, 240, 0.24)"
            strokeWidth={0.8}
          />

          {/* 2g. Highlight fino no topo e na borda direita da capa frontal */}
          <Line
            p1={vec(r, 0.75)}
            p2={vec(w - r, 0.75)}
            color="rgba(255, 250, 240, 0.26)"
            strokeWidth={0.85}
          />
          <Line
            p1={vec(w - 0.6, r)}
            p2={vec(w - 0.6, h - r)}
            color="rgba(255, 250, 240, 0.20)"
            strokeWidth={0.85}
          />
          <RoundedRect
            x={0.5}
            y={0.5}
            width={w - 1}
            height={h - 1}
            r={r}
            style="stroke"
            strokeWidth={0.8}
            color="rgba(255, 255, 255, 0.08)"
          />
        </Group>
      </Group>
    </Group>
  );
});

export interface Book3DProps {
  book: VisualBook;
  width?: number;
  height?: number;
  rotationDeg?: number;
  material?: Book3DSpec['material'];
  showShadow?: boolean;
  /** Sobrescreve o desgaste procedural da capa (padrão segue `prefs.coverEffect`). */
  coverEffect?: CoverEffect;
  /** Se true, permite inclinar o livro arrastando com o dedo (respeita reduzir movimento). */
  interactive?: boolean;
  renderMaterial?: Book3DNodesProps['renderMaterial'];
}

/**
 * Componente standalone `Book3D` com seu próprio Canvas dimensionado para acomodar
 * profundidade das páginas, rotação, sombra e inclinação tátil sem cortes.
 */
export const Book3D = memo(function Book3D({
  book,
  width = 112,
  height = Math.round(width * 1.48),
  rotationDeg = 8,
  material = 'hardcover',
  showShadow = true,
  coverEffect,
  interactive = false,
  renderMaterial,
}: Book3DProps) {
  const prefEffect = usePrefs((s) => s.prefs.coverEffect);
  const activeEffect = coverEffect ?? prefEffect;
  const reducedMotion = useReducedMotion();

  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  const canTilt = interactive && !reducedMotion;

  const panResponder = useMemo(() => {
    if (!canTilt) return null;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const reset = () => {
      tiltX.set(withSpring(0, { damping: 14, stiffness: 180, reduceMotion: ReduceMotion.System }));
      tiltY.set(withSpring(0, { damping: 14, stiffness: 180, reduceMotion: ReduceMotion.System }));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderMove: (_, g) => {
        tiltX.set(clamp(g.dx / 72));
        tiltY.set(clamp(g.dy / 72));
      },
      onPanResponderRelease: reset,
      onPanResponderTerminate: reset,
    });
  }, [canTilt, tiltX, tiltY]);

  const d = thickness(book.pageCount);
  const spec = useMemo<Book3DSpec>(
    () => ({
      book,
      width,
      height,
      thickness: d,
      rotationDeg,
      perspective: 0.33,
      material,
      light: { intensity: 0.85, angle: 35, ambient: 0.25 },
      seed: 0,
    }),
    [book, width, height, d, rotationDeg, material],
  );

  const extraInteractivePad = canTilt ? 8 : 0;
  const rad = Math.abs(degToRad(rotationDeg));
  const rotExtraW = Math.ceil(height * Math.sin(rad) * 0.55);
  const rotExtraH = Math.ceil(width * Math.sin(rad) * 0.55);
  const padLeft = 14 + rotExtraW + extraInteractivePad;
  const padRight = 18 + Math.ceil(d) + rotExtraW + extraInteractivePad;
  const padTop = 12 + Math.ceil(d / 3) + rotExtraH + extraInteractivePad;
  const padBottom = 22 + rotExtraH + extraInteractivePad;

  const canvasW = width + padLeft + padRight;
  const canvasH = height + padTop + padBottom;

  const canvas = (
    <Canvas style={{ width: canvasW, height: canvasH }}>
      <Book3DNodes
        spec={spec}
        x={padLeft}
        y={padTop}
        showShadow={showShadow}
        coverEffect={activeEffect}
        tiltX={canTilt ? tiltX : undefined}
        tiltY={canTilt ? tiltY : undefined}
        renderMaterial={renderMaterial}
      />
    </Canvas>
  );

  if (!panResponder) return canvas;

  return (
    <View
      {...panResponder.panHandlers}
      accessible={false}
      style={{ width: canvasW, height: canvasH }}
    >
      {canvas}
    </View>
  );
});
