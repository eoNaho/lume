import React, { memo, useEffect, useMemo } from 'react';
import { Pressable } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import {
  Canvas,
  Circle,
  Group,
  LinearGradient,
  Line,
  Path,
  RoundedRect,
  Shadow,
  Skia,
  Text as SkiaText,
  useFont,
  vec,
} from '@shopify/react-native-skia';
import { FONT_ASSETS } from '../fonts';
import { CASSETTE_SHELLS, cassetteGeometry } from '../generators/cassette';
import { VISUAL_TOKENS } from '../tokens';
import type { SpineSpec } from '../types';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const PAD_X = 3;
const PAD_TOP = 4;
const PAD_BOTTOM = 6;
/** Cor da fita magnética. */
const TAPE = '#3B2A20';
const HUB = '#ECE6DA';

let cachedFont: ReturnType<typeof useFont> = null;

export interface CassetteSpineProps {
  spec: SpineSpec;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  liftDp?: number;
  compact?: boolean;
}

/** Audiolivro na prateleira: fita cassete em pé (geometria em `generators/cassette.ts`). */
export const CassetteSpine = memo(function CassetteSpine({ spec, onPress, onLongPress, selected = false, liftDp = 8, compact = false }: CassetteSpineProps) {
  const { width: w, height: h, title, color, textColor } = spec;
  const reducedMotion = useReducedMotion();
  const loaded = useFont(FONT_ASSETS.LiterataMedium, 11.5);
  if (loaded && !cachedFont) cachedFont = loaded;
  const font = loaded ?? cachedFont;

  const translateY = useSharedValue(selected ? -liftDp : 0);
  const pressScale = useSharedValue(1);
  useEffect(() => {
    translateY.set(
      withTiming(selected ? (reducedMotion ? -3 : -liftDp) : 0, { duration: reducedMotion ? 100 : 190, easing: EASE_OUT, reduceMotion: ReduceMotion.System }),
    );
  }, [selected, liftDp, reducedMotion, translateY]);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.get() }, { scale: pressScale.get() }] }));

  const g = useMemo(() => cassetteGeometry(PAD_X, PAD_TOP, w, h, spec.progress ?? 0), [w, h, spec.progress]);
  const shell = CASSETTE_SHELLS[spec.seed % CASSETTE_SHELLS.length];
  const headPath = useMemo(
    () => Skia.Path.MakeFromSVGString(`${g.head.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')} Z`) ?? Skia.Path.Make(),
    [g],
  );

  const titleLayout = useMemo(() => {
    if (!font) return null;
    const label = title.length > 40 ? `${title.slice(0, 39).trimEnd()}…` : title;
    const tw = font.measureText(label).width;
    const m = font.getMetrics();
    const maxThick = Math.max(6, g.window.x - (g.stripe.x + g.stripe.w) - 4);
    const scale = Math.min(1, g.title.length / Math.max(1, tw), maxThick / Math.max(1, -m.ascent + m.descent));
    return { label, tw, scale, baseline: -(m.ascent + m.descent) / 2 };
  }, [font, title, g]);

  const canvasW = w + PAD_X * 2;
  const canvasH = h + PAD_TOP + PAD_BOTTOM;

  return (
    <AnimatedPressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => {
        if (!reducedMotion) pressScale.set(withTiming(0.97, { duration: 110, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
      }}
      onPressOut={() => pressScale.set(withTiming(1, { duration: 150, easing: EASE_OUT, reduceMotion: ReduceMotion.System }))}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ selected }}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      style={[
        {
          minWidth: compact ? w : Math.max(VISUAL_TOKENS.metrics.spineMinWidth, w),
          minHeight: VISUAL_TOKENS.metrics.minTouchTarget,
          alignItems: 'center',
          justifyContent: 'flex-end',
          marginHorizontal: 1,
        },
        animStyle,
      ]}
    >
      <Canvas style={{ width: canvasW, height: canvasH }}>
        {/* caixa de plástico */}
        <RoundedRect x={g.shell.x} y={g.shell.y} width={g.shell.w} height={g.shell.h} r={g.shell.r} color={shell.body}>
          <Shadow dx={2} dy={3} blur={4} color="#00000099" />
        </RoundedRect>
        <RoundedRect x={g.shell.x + 0.5} y={g.shell.y + 0.5} width={g.shell.w - 1} height={g.shell.h - 1} r={g.shell.r} color={shell.edge} style="stroke" strokeWidth={1} />

        {/* etiqueta com a cor do livro, listra de destaque e título */}
        <RoundedRect x={g.label.x} y={g.label.y} width={g.label.w} height={g.label.h} r={g.label.r} color={color} />
        <RoundedRect x={g.stripe.x} y={g.stripe.y} width={g.stripe.w} height={g.stripe.h} r={1} color={spec.accentColor ?? textColor} opacity={0.85} />
        {titleLayout && font ? (
          <Group origin={vec(g.title.cx, g.title.cy)} transform={[{ rotate: -Math.PI / 2 }, { scale: titleLayout.scale }]}>
            <SkiaText x={g.title.cx - titleLayout.tw / 2} y={g.title.cy + titleLayout.baseline} font={font} text={titleLayout.label} color={textColor} />
          </Group>
        ) : null}

        {/* janela com os carretéis: a fita passa de cima para baixo conforme o progresso */}
        <RoundedRect x={g.window.x} y={g.window.y} width={g.window.w} height={g.window.h} r={g.window.r} color="#0C0B0BDD" />
        {g.reels.map((reel) => (
          <Group key={reel.cy}>
            <Circle cx={reel.cx} cy={reel.cy} r={reel.tape} color={TAPE} />
            <Circle cx={reel.cx} cy={reel.cy} r={reel.hub} color={HUB} />
            <Circle cx={reel.cx} cy={reel.cy} r={reel.hub * 0.45} color={shell.body} />
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const a = (i * Math.PI) / 3;
              return (
                <Line
                  key={i}
                  p1={vec(reel.cx + Math.cos(a) * reel.hub * 0.45, reel.cy + Math.sin(a) * reel.hub * 0.45)}
                  p2={vec(reel.cx + Math.cos(a) * reel.hub * 0.8, reel.cy + Math.sin(a) * reel.hub * 0.8)}
                  color={shell.body}
                  strokeWidth={1}
                />
              );
            })}
          </Group>
        ))}

        {/* abertura do cabeçote e parafusos */}
        <Path path={headPath} color={shell.edge} />
        {g.screws.map((s) => (
          <Circle key={`${s.cx}:${s.cy}`} cx={s.cx} cy={s.cy} r={s.r} color={shell.screw} />
        ))}

        {/* brilho do plástico */}
        <RoundedRect x={g.shell.x} y={g.shell.y} width={g.shell.w} height={g.shell.h} r={g.shell.r}>
          <LinearGradient
            start={vec(g.shell.x, g.shell.y)}
            end={vec(g.shell.x + g.shell.w, g.shell.y + g.shell.h)}
            colors={['#FFFFFF26', '#FFFFFF00', '#00000000', '#00000038']}
            positions={[0, 0.3, 0.7, 1]}
          />
        </RoundedRect>
        {selected ? (
          <RoundedRect
            x={g.shell.x + 0.75}
            y={g.shell.y + 0.75}
            width={g.shell.w - 1.5}
            height={g.shell.h - 1.5}
            r={g.shell.r}
            style="stroke"
            strokeWidth={1.5}
            color="rgba(234, 227, 215, 0.55)"
          />
        ) : null}
      </Canvas>
    </AnimatedPressable>
  );
});
