import React, { memo, useMemo, useState } from 'react';
import {
  PixelRatio,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  RoundedRect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import { mix } from '@/theme/packs';
import { Text } from '@/ui/Text';
import { FONT_FAMILY } from '../fonts';
import { useExtractedCoverPalette } from '../generators/coverPaletteSkia';
import { resolveBannerSpec } from '../generators/composition';
import { thickness } from '../generators/seed';
import { GrainOverlay } from '../materials/MaterialSurface';
import { getPresetConfig } from '../presets';
import { VISUAL_TOKENS } from '../tokens';
import type { BannerSpec, Book3DSpec, Preset, VisualBook } from '../types';
import { Book3DNodes } from './Book3D';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

interface BannerArtProps {
  spec: BannerSpec;
  width: number;
  height: number;
  stacked: boolean;
  /** Offset normalizado de parallax horizontal [-1..1] ao deslizar no carrossel. */
  parallax?: SharedValue<number>;
}

/**
 * Camada gráfica Skia do EditorialBanner:
 * desenha fundo, iluminação radial, arte do preset (fabric / geometric / arch / minimal),
 * textura de grão sutil e o livro 2.5D unificado no mesmo Canvas.
 */
const BannerArt = memo(function BannerArt({
  spec,
  width,
  height,
  stacked,
  parallax,
}: BannerArtProps) {
  const { book, preset, palette, seed } = spec;
  const cfg = getPresetConfig(preset);
  const reducedMotion = useReducedMotion();

  // Dimensões responsivas do livro em 2.5D preservando área textual de ~54%
  const bookH = stacked
    ? Math.min(164, Math.max(124, Math.round(width * 0.44)))
    : Math.min(182, Math.max(134, Math.round(height * cfg.bookHeightRatio)));
  const bookW = Math.round(bookH * 0.68);
  const bookD = thickness(book.pageCount);

  const bookX = stacked
    ? Math.round((width - bookW - bookD * 0.6) / 2)
    : Math.round(width * cfg.bookCenterXRatio - bookW / 2);
  const bookY = stacked
    ? Math.round(height - bookH - 20)
    : Math.round(height * cfg.bookCenterYRatio - bookH / 2);

  const book3DSpec = useMemo<Book3DSpec>(
    () => ({
      book,
      width: bookW,
      height: bookH,
      thickness: bookD,
      rotationDeg: cfg.bookRotationDeg,
      perspective: 0.33,
      material: cfg.bookMaterial,
      light: {
        intensity: cfg.lightIntensity,
        angle: cfg.lightAngle,
        ambient: 0.28,
      },
      seed,
    }),
    [book, bookW, bookH, bookD, cfg, seed],
  );

  // Parallax leve controlado por Reanimated (desativado automaticamente em movimento reduzido)
  const bgTransform = useDerivedValue(() => {
    const p = reducedMotion || !parallax ? 0 : parallax.get();
    return [{ translateX: p * -10 }];
  });

  const bookTransform = useDerivedValue(() => {
    const p = reducedMotion || !parallax ? 0 : parallax.get();
    return [{ translateX: p * 14 }];
  });

  // Paths Bézier em 3 camadas para o preset `fabric` (cristas claras + vales escuros, Spec seção 07)
  const fabricPaths = useMemo(() => {
    if (preset !== 'fabric') return null;
    const backFold = Skia.Path.MakeFromSVGString(
      `M ${-20} ${height * 0.78} C ${width * 0.25} ${height * 0.68}, ${width * 0.56} ${height * 0.48}, ${width + 20} ${height * 0.56} L ${width + 20} ${height + 20} L ${-20} ${height + 20} Z`,
    );
    const midFold = Skia.Path.MakeFromSVGString(
      `M ${width * 0.14} ${height + 12} C ${width * 0.36} ${height * 0.78}, ${width * 0.54} ${height * 0.88}, ${width * 0.72} ${height * 0.73} C ${width * 0.86} ${height * 0.62}, ${width * 0.94} ${height * 0.70}, ${width + 24} ${height * 0.60} L ${width + 24} ${height + 20} Z`,
    );
    const frontCrest = Skia.Path.MakeFromSVGString(
      `M ${width * 0.32} ${height + 16} C ${width * 0.48} ${height * 0.89}, ${width * 0.66} ${height * 0.95}, ${width * 0.84} ${height * 0.82} C ${width * 0.92} ${height * 0.76}, ${width * 0.98} ${height * 0.79}, ${width + 20} ${height * 0.74} L ${width + 20} ${height + 20} Z`,
    );
    const ridgeHighlight = Skia.Path.MakeFromSVGString(
      `M ${width * 0.34} ${height * 0.98} C ${width * 0.52} ${height * 0.86}, ${width * 0.69} ${height * 0.91}, ${width * 0.87} ${height * 0.79} C ${width * 0.94} ${height * 0.74}, ${width * 0.99} ${height * 0.77}, ${width + 12} ${height * 0.73}`,
    );
    return { backFold, midFold, frontCrest, ridgeHighlight };
  }, [preset, width, height]);

  // Arco arquitetônico para o preset `arch`
  const archPath = useMemo(() => {
    if (preset !== 'arch') return null;
    const archW = stacked ? width * 0.72 : width * 0.46;
    const archLeft = stacked ? (width - archW) / 2 : width * 0.52;
    const archTop = stacked ? height * 0.36 : height * 0.08;
    const rx = archW / 2;
    return Skia.Path.MakeFromSVGString(
      `M ${archLeft} ${height + 10} V ${archTop + rx} A ${rx} ${rx} 0 0 1 ${archLeft + archW} ${archTop + rx} V ${height + 10} Z`,
    );
  }, [preset, width, height, stacked]);

  // Diagonais editoriais para o preset `geometric`
  const geometricDiag = useMemo(() => {
    if (preset !== 'geometric') return null;
    return Skia.Path.MakeFromSVGString(
      `M ${width * 0.44} ${height + 10} L ${width * 0.72} ${-10} L ${width + 20} ${-10} L ${width + 20} ${height + 10} Z`,
    );
  }, [preset, width, height]);

  const fabricCrest = mix(palette.accent, '#EE5644', 0.22);
  const fabricMid = mix(palette.accent, palette.bg, 0.36);
  const fabricValley = mix(palette.bgSecondary, '#090304', 0.5);

  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* 1. Fundo base com gradiente direcional */}
      <Rect x={0} y={0} width={width} height={height}>
        <LinearGradient
          start={vec(0, 0)}
          end={vec(width, height)}
          colors={[palette.bg, palette.bgSecondary]}
        />
      </Rect>

      {/* 2. Camadas temáticas do Preset (com parallax leve) */}
      <Group transform={bgTransform}>
        {preset === 'fabric' && (
          <Group>
            {/* Luz radial quente atrás do livro */}
            <Rect x={0} y={0} width={width} height={height}>
              <RadialGradient
                c={vec(bookX + bookW * 0.45, bookY + bookH * 0.42)}
                r={Math.max(width, height) * 0.62}
                colors={[`${mix(palette.accent, '#E84A39', 0.18)}66`, `${palette.bg}00`]}
              />
            </Rect>

            {/* Camada traseira de tecido (vale profundo) */}
            {fabricPaths?.backFold && (
              <Path path={fabricPaths.backFold}>
                <LinearGradient
                  start={vec(0, height * 0.5)}
                  end={vec(width, height)}
                  colors={[fabricMid, fabricValley, '#120405']}
                  positions={[0, 0.55, 1]}
                />
              </Path>
            )}

            {/* Camada média de tecido com cristas iluminadas e sombra projetada */}
            {fabricPaths?.midFold && (
              <Path path={fabricPaths.midFold}>
                <LinearGradient
                  start={vec(width * 0.3, height * 0.62)}
                  end={vec(width * 0.9, height)}
                  colors={[fabricCrest, palette.accent, fabricValley]}
                  positions={[0, 0.42, 1]}
                />
              </Path>
            )}

            {/* Dobra frontal em primeiro plano */}
            {fabricPaths?.frontCrest && (
              <Path path={fabricPaths.frontCrest}>
                <LinearGradient
                  start={vec(width * 0.4, height * 0.72)}
                  end={vec(width, height)}
                  colors={[mix(fabricCrest, '#F58473', 0.15), fabricMid, '#190607']}
                  positions={[0, 0.48, 1]}
                />
              </Path>
            )}

            {/* Brilho suave acompanhando a crista principal da dobra */}
            {fabricPaths?.ridgeHighlight && (
              <Path
                path={fabricPaths.ridgeHighlight}
                style="stroke"
                strokeWidth={2.5}
                color="rgba(255, 198, 184, 0.24)"
              >
                <BlurMask blur={3} style="normal" />
              </Path>
            )}
          </Group>
        )}

        {preset === 'geometric' && (
          <Group>
            {geometricDiag && (
              <Path path={geometricDiag} color="rgba(255, 255, 255, 0.04)" />
            )}
            {/* Círculo tonal luminoso atrás do livro */}
            <Circle
              cx={bookX + bookW * 0.52}
              cy={bookY + bookH * 0.48}
              r={Math.min(width, height) * 0.44}
            >
              <RadialGradient
                c={vec(bookX + bookW * 0.38, bookY + bookH * 0.34)}
                r={Math.min(width, height) * 0.48}
                colors={[mix(palette.accent, '#9AB6D0', 0.25), palette.accent, mix(palette.accent, palette.bgSecondary, 0.65)]}
                positions={[0, 0.6, 1]}
              />
            </Circle>
            {/* Linhas diagonais finas editoriais */}
            <Line
              p1={vec(width * 0.48, height)}
              p2={vec(width * 0.78, 0)}
              color="rgba(234, 227, 215, 0.14)"
              strokeWidth={1}
            />
            <Line
              p1={vec(width * 0.55, height)}
              p2={vec(width * 0.85, 0)}
              color="rgba(234, 227, 215, 0.07)"
              strokeWidth={1}
            />
          </Group>
        )}

        {preset === 'arch' && (
          <Group>
            {/* Nicho arquitetônico em arco com profundidade */}
            {archPath && (
              <Path path={archPath}>
                <LinearGradient
                  start={vec(width * 0.5, 0)}
                  end={vec(width, height)}
                  colors={[palette.accent, mix(palette.accent, '#3C0E0D', 0.55)]}
                />
              </Path>
            )}
            {/* Sombra sutil interna no contorno do arco */}
            {archPath && (
              <Path
                path={archPath}
                style="stroke"
                strokeWidth={2}
                color="rgba(0, 0, 0, 0.14)"
              />
            )}
          </Group>
        )}

        {preset === 'minimal' && (
          <Group>
            {/* Luz zenital suave atrás do livro */}
            <Rect x={0} y={0} width={width} height={height}>
              <RadialGradient
                c={vec(bookX + bookW * 0.5, bookY + bookH * 0.3)}
                r={Math.max(width, height) * 0.55}
                colors={['rgba(234, 227, 215, 0.12)', 'rgba(234, 227, 215, 0)']}
              />
            </Rect>
            {/* Pedestal geométrico minimalista na base */}
            <RoundedRect
              x={0}
              y={height - 34}
              width={width}
              height={42}
              r={0}
            >
              <LinearGradient
                start={vec(0, height - 34)}
                end={vec(0, height)}
                colors={[mix(palette.accent, '#3E5247', 0.35), mix(palette.bgSecondary, '#080C0A', 0.45)]}
              />
            </RoundedRect>
            <Line
              p1={vec(0, height - 33.5)}
              p2={vec(width, height - 33.5)}
              color="rgba(234, 227, 215, 0.18)"
              strokeWidth={1}
            />
          </Group>
        )}

        {/* Grain sutil de película/papel sobre a cena de fundo */}
        <GrainOverlay x={0} y={0} width={width} height={height} seed={seed} intensity={0.028} />
      </Group>

      {/* 3. Scrim discreto à esquerda garantindo contraste impecável para a área textual */}
      {cfg.textScrimOpacity > 0 && !stacked && (
        <Rect x={0} y={0} width={width * 0.64} height={height}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(width * 0.64, 0)}
            colors={[
              `rgba(10, 6, 7, ${cfg.textScrimOpacity})`,
              `rgba(10, 6, 7, ${(cfg.textScrimOpacity * 0.45).toFixed(3)})`,
              'rgba(10, 6, 7, 0)',
            ]}
            positions={[0, 0.62, 1]}
          />
        </Rect>
      )}

      {/* 4. Livro 2.5D real (capa real ou fallback tipográfico) com parallax independente */}
      <Group transform={bookTransform}>
        <Book3DNodes spec={book3DSpec} x={bookX} y={bookY} showShadow />
      </Group>
    </Canvas>
  );
});

export interface EditorialBannerProps {
  book: VisualBook;
  /** Força um preset específico (útil para showcase/curadoria); padrão é determinístico por livro e gênero. */
  preset?: Preset;
  eyebrow?: string;
  ctaLabel?: string;
  onPress?: () => void;
  /** Offset normalizado [-1..1] para parallax horizontal em carrossel. */
  parallax?: SharedValue<number>;
  /** Largura conhecida antecipadamente (ex.: vinda do carrossel) para pintar no frame 0 sem esperar onLayout. */
  initialWidth?: number;
}

/**
 * Banner editorial híbrido (Spec v1.0, seção 07):
 * - Skia Canvas absoluto para fundo, iluminação, tecido/ornamentos e livro 2.5D
 * - View nativa acima para eyebrow, título serifado, sinopse e CTA acessível
 * - Adapta automaticamente altura e layout quando o texto/fonte do sistema é ampliado
 */
export const EditorialBanner = memo(function EditorialBanner({
  book,
  preset,
  eyebrow,
  ctaLabel,
  onPress,
  parallax,
  initialWidth,
}: EditorialBannerProps) {
  const fontScale = PixelRatio.getFontScale();
  const initialStacked = fontScale > 1.35 || (initialWidth !== undefined && initialWidth > 0 && initialWidth < 310);
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: initialWidth ?? 0,
    height: initialStacked ? 390 : VISUAL_TOKENS.metrics.bannerHeight,
  });
  const reducedMotion = useReducedMotion();
  const ctaScale = useSharedValue(1);

  // Extrai paleta real da capa fora do caminho crítico quando o livro tiver imagem
  const extracted = useExtractedCoverPalette(
    book.id,
    book.coverUrl,
    book.coverRevision,
    book.coverHeaders,
  );

  const spec = useMemo(
    () =>
      resolveBannerSpec(book, {
        preset,
        eyebrow,
        ctaLabel,
        extractedColors: extracted,
      }),
    [book, preset, eyebrow, ctaLabel, extracted],
  );

  // Se fonte ampliada (>1.35x) ou tela muito estreita (<310dp), empilha livro abaixo do texto para nunca sobrepor CTA
  const stacked = fontScale > 1.35 || (size.width > 0 && size.width < 310);
  const titleFontSize = fontScale > 1.15 ? 23 : book.title.length > 15 ? 24 : 28;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    if (w > 0 && h > 0 && (w !== size.width || h !== size.height)) {
      setSize({ width: w, height: h });
    }
  };

  const ctaAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaScale.get() }],
  }));

  return (
    <View
      onLayout={onLayout}
      style={{
        minHeight: stacked ? 390 : VISUAL_TOKENS.metrics.bannerHeight,
        borderRadius: VISUAL_TOKENS.radius.banner,
        overflow: 'hidden',
        backgroundColor: spec.palette.bg,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.08)',
      }}
    >
      {size.width > 0 && (
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={StyleSheet.absoluteFill}
        >
          <BannerArt
            spec={spec}
            width={size.width}
            height={size.height}
            stacked={stacked}
            parallax={parallax}
          />
        </View>
      )}

      {/* Área textual nativa (~52% da largura em layout padrão — Spec seção 02) */}
      <View
        style={{
          width: stacked ? '100%' : '52%',
          padding: 20,
          paddingRight: stacked ? 20 : 12,
          paddingBottom: stacked ? 204 : 20,
          justifyContent: 'space-between',
          minHeight: stacked ? undefined : VISUAL_TOKENS.metrics.bannerHeight,
        }}
      >
        <View>
          <Text
            weight={700}
            style={{
              fontSize: 9.5,
              lineHeight: 13,
              letterSpacing: 1.4,
              textTransform: 'uppercase',
              color: spec.palette.fg,
              opacity: 0.72,
            }}
            numberOfLines={1}
          >
            {spec.eyebrow}
          </Text>

          {/* Filete editorial sob o eyebrow (detalhe da referência visual) */}
          <View
            style={{
              width: 24,
              height: 1.5,
              backgroundColor: spec.preset === 'arch' ? spec.palette.accent : VISUAL_TOKENS.colors.accent,
              marginTop: 7,
              marginBottom: 9,
              opacity: 0.9,
            }}
          />

          <Text
            style={{
              fontFamily: FONT_FAMILY.serifMediumItalic,
              fontSize: titleFontSize,
              lineHeight: Math.round(titleFontSize * 1.12),
              color: spec.palette.fg,
              letterSpacing: -0.2,
            }}
            numberOfLines={3}
          >
            {book.title}
          </Text>

          <Text
            style={{
              fontSize: 12.5,
              lineHeight: 17.5,
              color: spec.palette.muted,
              marginTop: 8,
            }}
            numberOfLines={3}
          >
            {spec.summary}
          </Text>
        </View>

        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel={`${spec.ctaLabel.replace('→', '').trim()}: ${book.title}`}
          onPress={onPress}
          onPressIn={() => {
            if (!reducedMotion) {
              ctaScale.set(withTiming(0.97, { duration: 110, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
            }
          }}
          onPressOut={() => {
            ctaScale.set(withTiming(1, { duration: 150, easing: EASE_OUT, reduceMotion: ReduceMotion.System }));
          }}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          style={[
            {
              alignSelf: 'flex-start',
              marginTop: 14,
              minHeight: 38,
              paddingHorizontal: 16,
              paddingVertical: 9,
              borderRadius: VISUAL_TOKENS.radius.pill,
              backgroundColor: spec.palette.ctaBg,
              justifyContent: 'center',
              alignItems: 'center',
            },
            ctaAnimStyle,
          ]}
        >
          <Text
            weight={700}
            style={{
              fontSize: 12.5,
              lineHeight: 16,
              color: spec.palette.ctaFg,
            }}
            numberOfLines={1}
          >
            {spec.ctaLabel}
          </Text>
        </AnimatedPressable>
      </View>
    </View>
  );
});
