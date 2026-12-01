import React, { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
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
  Circle,
  Group,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { mix } from '@/theme/packs';
import { Text } from '@/ui/Text';
import { FONT_FAMILY } from '../fonts';
import { ensureContrast } from '../generators/palette';
import { hash } from '../generators/seed';
import { GrainOverlay } from '../materials/MaterialSurface';
import { VISUAL_TOKENS } from '../tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

export type CuratedCardVariant = 'light' | 'wine' | 'navy' | 'dark';

export interface CuratedCollectionCardProps {
  id: string;
  eyebrow?: string;
  title: string;
  description: string;
  meta?: string;
  variant?: CuratedCardVariant;
  width?: number;
  height?: number;
  onPress?: () => void;
}

const VARIANT_PALETTES: Record<
  CuratedCardVariant,
  { bg: string; bg2: string; fg: string; muted: string; sun: string; wave: string; wave2: string }
> = {
  light: {
    bg: '#EAE3D7',
    bg2: '#DFD6C5',
    fg: '#1A1714',
    muted: '#59524A',
    sun: '#C8372B',
    wave: '#1A2D3D',
    wave2: '#284156',
  },
  wine: {
    bg: '#3B1417',
    bg2: '#1C090B',
    fg: '#EFE8DC',
    muted: '#BFAEA5',
    sun: '#C8382B',
    wave: '#6E1E1D',
    wave2: '#9E2A23',
  },
  navy: {
    bg: '#162433',
    bg2: '#0D151F',
    fg: '#EFE8DC',
    muted: '#A5B4C2',
    sun: '#D4A55F',
    wave: '#263D54',
    wave2: '#3B5875',
  },
  dark: {
    bg: '#202124',
    bg2: '#121316',
    fg: '#EFE8DC',
    muted: '#A5A09A',
    sun: '#C53227',
    wave: '#33353B',
    wave2: '#464850',
  },
};

/**
 * Cartão editorial de Coleção Curada (página 2 da referência: "Recomeços", "Vozes Femininas").
 * Fundo procedural em Skia (sol + ondas/dobras orgânicas + grain sutil) com texto nativo acessível.
 */
export const CuratedCollectionCard = memo(function CuratedCollectionCard({
  id,
  eyebrow = 'COLEÇÃO',
  title,
  description,
  meta,
  variant,
  width = 256,
  height = 148,
  onPress,
}: CuratedCollectionCardProps) {
  const reducedMotion = useReducedMotion();
  const pressScale = useSharedValue(1);
  const [size, setSize] = useState({ width, height });

  const seed = useMemo(() => hash(`v1:collection:${id}`), [id]);
  const resolvedVariant: CuratedCardVariant = useMemo(() => {
    if (variant) return variant;
    const list: CuratedCardVariant[] = ['light', 'wine', 'navy', 'dark'];
    return list[seed % list.length];
  }, [variant, seed]);

  const pal = VARIANT_PALETTES[resolvedVariant];
  const checkedFg = useMemo(() => ensureContrast(pal.fg, pal.bg, 4.5).fg, [pal.fg, pal.bg]);
  const checkedMuted = useMemo(() => ensureContrast(pal.muted, pal.bg, 4.5).fg, [pal.muted, pal.bg]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    if (w > 0 && h > 0 && (w !== size.width || h !== size.height)) {
      setSize({ width: w, height: h });
    }
  };

  const wavePaths = useMemo(() => {
    const w = size.width;
    const h = size.height;
    const back = Skia.Path.MakeFromSVGString(
      `M ${w * 0.24} ${h + 6} C ${w * 0.44} ${h * 0.72}, ${w * 0.68} ${h * 0.46}, ${w + 10} ${h * 0.56} L ${w + 10} ${h + 10} Z`,
    );
    const front = Skia.Path.MakeFromSVGString(
      `M ${w * 0.36} ${h + 8} C ${w * 0.56} ${h * 0.80}, ${w * 0.78} ${h * 0.62}, ${w + 12} ${h * 0.70} L ${w + 12} ${h + 10} Z`,
    );
    return { back, front };
  }, [size.width, size.height]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.get() }],
  }));

  return (
    <AnimatedPressable
      onLayout={onLayout}
      onPress={onPress}
      onPressIn={() => {
        if (!reducedMotion) {
          pressScale.set(withTiming(0.98, { duration: 120, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
        }
      }}
      onPressOut={() => {
        pressScale.set(withTiming(1, { duration: 160, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
      }}
      accessibilityRole="button"
      accessibilityLabel={`${eyebrow} ${title}. ${description}${meta ? `. ${meta}` : ''}`}
      style={[
        {
          width,
          minHeight: height,
          borderRadius: VISUAL_TOKENS.radius.banner,
          overflow: 'hidden',
          backgroundColor: pal.bg,
          borderWidth: 1,
          borderColor: resolvedVariant === 'light' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)',
        },
        animStyle,
      ]}
    >
      {/* Arte procedural em Skia (decorativa; foco do TalkBack vai para o texto nativo) */}
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={StyleSheet.absoluteFill}
      >
        <Canvas style={StyleSheet.absoluteFill}>
        <Rect x={0} y={0} width={size.width} height={size.height}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(size.width, size.height)}
            colors={[pal.bg, pal.bg2]}
          />
        </Rect>

        {/* Luz radial sutil no canto gráfico */}
        <Rect x={0} y={0} width={size.width} height={size.height}>
          <RadialGradient
            c={vec(size.width * 0.80, size.height * 0.42)}
            r={size.width * 0.46}
            colors={[`${pal.sun}38`, `${pal.bg}00`]}
          />
        </Rect>

        {/* Sol editorial no quadrante superior direito (como "Recomeços" na página 2) */}
        {resolvedVariant === 'light' || resolvedVariant === 'navy' ? (
          <Circle
            cx={size.width * 0.80}
            cy={size.height * 0.42}
            r={size.height * 0.25}
            color={pal.sun}
          />
        ) : null}

        {/* Camadas orgânicas de onda / dobra editorial */}
        {wavePaths.back && (
          <Path path={wavePaths.back}>
            <LinearGradient
              start={vec(size.width * 0.3, size.height * 0.5)}
              end={vec(size.width, size.height)}
              colors={[pal.wave2, pal.wave]}
            />
          </Path>
        )}
        {wavePaths.front && (
          <Path path={wavePaths.front}>
            <LinearGradient
              start={vec(size.width * 0.4, size.height * 0.6)}
              end={vec(size.width, size.height)}
              colors={[mix(pal.wave, '#000000', 0.2), pal.wave]}
            />
          </Path>
        )}

        <GrainOverlay x={0} y={0} width={size.width} height={size.height} seed={seed} intensity={0.025} />
        </Canvas>
      </View>

      {/* Tipografia nativa editorial à esquerda */}
      <View style={{ padding: 18, width: '68%', flex: 1, justifyContent: 'space-between' }}>
        <View>
          <Text
            weight={700}
            style={{
              fontSize: 9.5,
              lineHeight: 13,
              letterSpacing: 1.3,
              textTransform: 'uppercase',
              color: checkedFg,
              opacity: 0.65,
            }}
            numberOfLines={1}
          >
            {eyebrow}
          </Text>
          <Text
            style={{
              fontFamily: FONT_FAMILY.serifMediumItalic,
              fontSize: 23,
              lineHeight: 27,
              color: checkedFg,
              marginTop: 4,
              letterSpacing: -0.2,
            }}
            numberOfLines={2}
          >
            {title}
          </Text>
          <Text
            style={{
              fontSize: 12,
              lineHeight: 16.5,
              color: checkedMuted,
              marginTop: 6,
            }}
            numberOfLines={3}
          >
            {description}
          </Text>
        </View>

        {meta ? (
          <Text
            weight={600}
            style={{
              fontSize: 11,
              lineHeight: 14,
              color: checkedFg,
              opacity: 0.72,
              marginTop: 8,
            }}
            numberOfLines={1}
          >
            {meta}
          </Text>
        ) : null}
      </View>
    </AnimatedPressable>
  );
});
