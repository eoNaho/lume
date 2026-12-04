import React, { memo, useEffect, useMemo } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  Canvas,
  Group,
  Line,
  LinearGradient,
  RoundedRect,
  Shadow,
  Text as SkiaText,
  rrect,
  rect,
  useFont,
  vec,
} from '@shopify/react-native-skia';
import { usePrefs } from '@/core/prefs';
import type { CoverEffect } from '@/theme/fx';
import { FONT_ASSETS } from '../fonts';
import { MaterialSurface } from '../materials/MaterialSurface';
import { VISUAL_TOKENS } from '../tokens';
import type { SpineSpec } from '../types';
import { CassetteSpine } from './CassetteSpine';
import { SkiaCoverFx } from './SkiaCoverFx';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Abreviação editorial segura para lombadas muito longas:
 * só entra em cena quando o título precisaria encolher abaixo de 68% para caber.
 */
export function fitSpineLabel(title: string, maxChars = 22): string {
  const clean = title.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

export interface BookSpineProps {
  spec: SpineSpec;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  /** Renderizador opcional de camada de material/shader (Etapa 3). */
  renderMaterial?: (bounds: { x: number; y: number; width: number; height: number; r: number }) => React.ReactNode;
  /** Elevação em dp quando selecionado (spec: 6–10 dp). */
  liftDp?: number;
  /** Se true, permite alvo compacto (ex.: fileira de coleção), mantendo acessibilidade. */
  compact?: boolean;
  /** Sobrescreve o desgaste procedural da lombada (padrão segue `prefs.coverEffect` em livros). */
  coverEffect?: CoverEffect;
}

const PAD_X = 3;
const PAD_TOP = 4;
const PAD_BOTTOM = 6;

// Cache em módulo das fontes Skia para que lombadas recém-montadas (ex.: Retrospectiva/Coleções)
// renderizem o título já no frame 0, sem escalonamento assíncrono entre irmãs.
let cachedVerticalFont: ReturnType<typeof useFont> = null;
let cachedStackedFont: ReturnType<typeof useFont> = null;

const PaperSpine = memo(function PaperSpine({
  spec,
  onPress,
  onLongPress,
  selected = false,
  renderMaterial,
  liftDp = 8,
  compact = false,
  coverEffect,
}: BookSpineProps) {
  const { width: w, height: h, title, stackedLines, color, textColor, bands = 'none' } = spec;
  const reducedMotion = useReducedMotion();
  const prefEffect = usePrefs((s) => s.prefs.coverEffect);
  const activeEffect: CoverEffect = coverEffect ?? (spec.genreId ? 'none' : prefEffect);

  // Literata (fonte literária oficial do Lume) para desenho vetorial das lombadas no Canvas Skia
  const loadedVertical = useFont(FONT_ASSETS.LiterataMedium, 14.5);
  const loadedStacked = useFont(FONT_ASSETS.LiterataMedium, 11.5);
  if (loadedVertical && !cachedVerticalFont) cachedVerticalFont = loadedVertical;
  if (loadedStacked && !cachedStackedFont) cachedStackedFont = loadedStacked;
  const verticalFont = loadedVertical ?? cachedVerticalFont;
  const stackedFont = loadedStacked ?? cachedStackedFont;

  const translateY = useSharedValue(selected ? -liftDp : 0);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    const target = selected ? (reducedMotion ? -3 : -liftDp) : 0;
    translateY.set(
      withTiming(target, {
        duration: reducedMotion ? 100 : 190,
        easing: EASE_OUT,
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [selected, liftDp, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }, { scale: pressScale.get() }],
  }));

  const r = VISUAL_TOKENS.radius.book;
  const x0 = PAD_X;
  const y0 = PAD_TOP;
  const canvasW = w + PAD_X * 2;
  const canvasH = h + PAD_TOP + PAD_BOTTOM;

  const clipRRect = useMemo(() => rrect(rect(x0, y0, w, h), r, r), [x0, y0, w, h, r]);

  const useStacked = Boolean(stackedLines && w >= 46 && stackedFont);

  const displayTitle = useMemo(() => {
    if (!verticalFont) return title;
    const rawW = verticalFont.measureText(title).width;
    const avail = h - 22;
    if (rawW <= avail / 0.68) return title;
    return fitSpineLabel(title, Math.max(10, Math.floor(avail / 6.5)));
  }, [title, verticalFont, h]);

  const textLayout = useMemo(() => {
    if (!verticalFont) return null;
    const tw = verticalFont.measureText(displayTitle).width;
    const metrics = verticalFont.getMetrics();
    const scale = Math.min(1, (h - 22) / Math.max(1, tw));
    const cx = x0 + w / 2;
    // Ligeiro deslocamento ótico para baixo nas lombadas de gênero (editorial)
    const cy = y0 + h * 0.54;
    const baselineOffset = -(metrics.ascent + metrics.descent) / 2;
    return { tw, scale, cx, cy, baselineOffset };
  }, [verticalFont, displayTitle, h, w, x0, y0]);

  const stackedLayout = useMemo(() => {
    if (!useStacked || !stackedLines || !stackedFont) return null;
    const [line1, line2] = stackedLines;
    const w1 = stackedFont.measureText(line1).width;
    const w2 = stackedFont.measureText(line2).width;
    const maxW = Math.max(w1, w2, 1);
    const scale = Math.min(1, (w - 8) / maxW);
    const cx = x0 + w / 2;
    const baseY = y0 + h - 26;
    return { line1, line2, w1, w2, scale, cx, baseY };
  }, [useStacked, stackedLines, stackedFont, w, h, x0, y0]);

  // Determina cor sutil dos frisos de encadernação de acordo com a luminosidade do texto
  const isLightText = textColor.toUpperCase() === '#EFE7DB' || textColor.toUpperCase() === '#EAE3D7' || textColor.toUpperCase() === '#EDE5D9' || textColor.toUpperCase() === '#F1EAE0';
  const bandHighlight = isLightText ? 'rgba(255, 245, 232, 0.22)' : 'rgba(255, 255, 255, 0.35)';
  const bandShadow = isLightText ? 'rgba(0, 0, 0, 0.42)' : 'rgba(0, 0, 0, 0.16)';

  const minWidth = compact ? w : Math.max(VISUAL_TOKENS.metrics.spineMinWidth, w);

  return (
    <AnimatedPressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => {
        if (!reducedMotion) {
          pressScale.set(withTiming(0.97, { duration: 110, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
        }
      }}
      onPressOut={() => {
        pressScale.set(withTiming(1, { duration: 150, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
      }}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ selected }}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      style={[
        {
          minWidth,
          minHeight: VISUAL_TOKENS.metrics.minTouchTarget,
          alignItems: 'center',
          justifyContent: 'flex-end',
          marginHorizontal: -2,
        },
        animStyle,
      ]}
    >
      <Canvas style={{ width: canvasW, height: canvasH }}>
        {/* 1. Sombra de contato atrás da base + corpo base da lombada */}
        <RoundedRect x={x0} y={y0} width={w} height={h} r={r} color={color}>
          <Shadow dx={2} dy={3} blur={4} color="#00000099" />
          <Shadow dx={-1} dy={1} blur={2} color="#00000055" />
        </RoundedRect>

        {/* 2. Grupo recortado à silhueta da lombada */}
        <Group clip={clipRRect}>
          {/* 2a. Camada procedural de material/shader (papel, hardcover, couro, tecido) */}
          {renderMaterial ? (
            renderMaterial({ x: x0, y: y0, width: w, height: h, r })
          ) : (
            <MaterialSurface
              material={spec.material}
              color={color}
              seed={spec.seed}
              x={x0}
              y={y0}
              width={w}
              height={h}
              r={r}
            />
          )}

          {/* 2b. Gradiente lateral cilíndrico: borda esquerda escura -> highlight estreito -> corpo -> sombra direita */}
          <RoundedRect x={x0} y={y0} width={w} height={h} r={r}>
            <LinearGradient
              start={vec(x0, y0)}
              end={vec(x0 + w, y0)}
              colors={[
                '#0000005E',
                '#FFFFFF38',
                '#FFFFFF10',
                '#00000000',
                '#00000018',
                '#0000006E',
              ]}
              positions={[0, 0.09, 0.19, 0.34, 0.82, 1]}
            />
          </RoundedRect>

          {/* 2c. Iluminação vertical sutil: luz suave vindo de cima, sombra de contato no pé */}
          <RoundedRect x={x0} y={y0} width={w} height={h} r={r}>
            <LinearGradient
              start={vec(x0, y0)}
              end={vec(x0, y0 + h)}
              colors={['#FFFFFF22', '#FFFFFF00', '#00000000', '#00000044']}
              positions={[0, 0.12, 0.84, 1]}
            />
          </RoundedRect>

          {/* 2d. Detalhes opcionais de encadernação (frisos / nervuras / charneira) */}
          {bands === 'minimal' && (
            <>
              <Line p1={vec(x0 + 2, y0 + 11)} p2={vec(x0 + w - 2, y0 + 11)} color={bandShadow} strokeWidth={1} />
              <Line p1={vec(x0 + 2, y0 + 12)} p2={vec(x0 + w - 2, y0 + 12)} color={bandHighlight} strokeWidth={0.75} />
            </>
          )}
          {bands === 'double' && (
            <>
              <Line p1={vec(x0 + 2, y0 + 11)} p2={vec(x0 + w - 2, y0 + 11)} color={bandHighlight} strokeWidth={0.8} />
              <Line p1={vec(x0 + 2, y0 + 14)} p2={vec(x0 + w - 2, y0 + 14)} color={bandHighlight} strokeWidth={0.8} />
              <Line p1={vec(x0 + 2, y0 + h - 13)} p2={vec(x0 + w - 2, y0 + h - 13)} color={bandHighlight} strokeWidth={0.8} />
              <Line p1={vec(x0 + 2, y0 + h - 10)} p2={vec(x0 + w - 2, y0 + h - 10)} color={bandShadow} strokeWidth={1} />
            </>
          )}
          {bands === 'classic' && (
            <>
              {[13, 18, h - 16, h - 11].map((offset) => (
                <Group key={offset}>
                  <Line p1={vec(x0 + 2, y0 + offset)} p2={vec(x0 + w - 2, y0 + offset)} color={bandShadow} strokeWidth={1.1} />
                  <Line p1={vec(x0 + 2, y0 + offset + 1)} p2={vec(x0 + w - 2, y0 + offset + 1)} color={bandHighlight} strokeWidth={0.8} />
                </Group>
              ))}
            </>
          )}

          {/* 2e. Realce sutil de seleção no topo da lombada */}
          {selected && (
            <RoundedRect
              x={x0 + 0.75}
              y={y0 + 0.75}
              width={w - 1.5}
              height={h - 1.5}
              r={r - 0.5}
              style="stroke"
              strokeWidth={1.5}
              color="rgba(234, 227, 215, 0.55)"
            />
          )}

          {/* 2f. Patina/desgaste unificado conforme preferência CoverEffect */}
          {activeEffect !== 'none' ? (
            <SkiaCoverFx
              effect={activeEffect}
              kind="spine"
              seed={spec.id}
              x={x0}
              y={y0}
              width={w}
              height={h}
              radius={r}
            />
          ) : null}

          {/* 3. Título editorial serifado */}
          {stackedLayout && stackedFont ? (
            <Group
              origin={vec(stackedLayout.cx, stackedLayout.baseY)}
              transform={[{ scale: stackedLayout.scale }]}
            >
              <SkiaText
                x={stackedLayout.cx - stackedLayout.w1 / 2}
                y={stackedLayout.baseY}
                font={stackedFont}
                text={stackedLayout.line1}
                color={textColor}
              />
              <SkiaText
                x={stackedLayout.cx - stackedLayout.w2 / 2}
                y={stackedLayout.baseY + 14}
                font={stackedFont}
                text={stackedLayout.line2}
                color={textColor}
              />
            </Group>
          ) : textLayout && verticalFont ? (
            <Group
              origin={vec(textLayout.cx, textLayout.cy)}
              transform={[{ rotate: -Math.PI / 2 }, { scale: textLayout.scale }]}
            >
              <SkiaText
                x={textLayout.cx - textLayout.tw / 2}
                y={textLayout.cy + textLayout.baselineOffset}
                font={verticalFont}
                text={displayTitle}
                color={textColor}
              />
            </Group>
          ) : null}
        </Group>
      </Canvas>
    </AnimatedPressable>
  );
});

/** Lombada do livro; audiolivro (`spec.kind === 'cassette'`) aparece como fita cassete em pé. */
export const BookSpine = memo(function BookSpine(props: BookSpineProps) {
  return props.spec.kind === 'cassette' ? <CassetteSpine {...props} /> : <PaperSpine {...props} />;
});
