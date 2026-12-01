import React, { useCallback, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import { EditorialBanner } from '@/visual-engine/renderers/EditorialBanner';
import type { Preset, VisualBook } from '@/visual-engine/types';

export interface FeaturedBannerItem {
  book: VisualBook;
  preset?: Preset;
  eyebrow?: string;
  ctaLabel?: string;
  onPress?: () => void;
}

interface SlideProps {
  item: FeaturedBannerItem;
  index: number;
  slideWidth: number;
  scrollX: SharedValue<number>;
}

function FeaturedSlide({ item, index, slideWidth, scrollX }: SlideProps) {
  const parallax = useDerivedValue(() => {
    if (slideWidth <= 0) return 0;
    const center = index * slideWidth;
    return interpolate(
      scrollX.get(),
      [center - slideWidth, center, center + slideWidth],
      [-1, 0, 1],
      'clamp',
    );
  });

  return (
    <View style={{ width: slideWidth }}>
      <EditorialBanner
        book={item.book}
        preset={item.preset}
        eyebrow={item.eyebrow}
        ctaLabel={item.ctaLabel}
        onPress={item.onPress}
        parallax={parallax}
        initialWidth={slideWidth}
      />
    </View>
  );
}

export interface FeaturedBookCarouselProps {
  items: readonly FeaturedBannerItem[];
}

/**
 * Carrossel horizontal de destaques editoriais com parallax leve entre fundo e livro 2.5D
 * (Spec v1.0, seção 09: transição 220–320 ms, respeitando movimento reduzido).
 */
export function FeaturedBookCarousel({ items }: FeaturedBookCarouselProps) {
  const { c, accent } = useTheme();
  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollX = useSharedValue(0);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== width) setWidth(w);
  }, [width]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.set(event.contentOffset.x);
    },
  });

  if (!items.length) return null;

  if (items.length === 1) {
    const first = items[0];
    return (
      <EditorialBanner
        book={first.book}
        preset={first.preset}
        eyebrow={first.eyebrow}
        ctaLabel={first.ctaLabel}
        onPress={first.onPress}
      />
    );
  }

  return (
    <View onLayout={onLayout}>
      {width > 0 ? (
        <Animated.ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={onScroll}
          onMomentumScrollEnd={(e) => {
            const next = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
            setActiveIndex(Math.max(0, Math.min(items.length - 1, next)));
          }}
        >
          {items.map((item, idx) => (
            <FeaturedSlide
              key={`${item.book.id}-${item.preset ?? idx}`}
              item={item}
              index={idx}
              slideWidth={width}
              scrollX={scrollX}
            />
          ))}
        </Animated.ScrollView>
      ) : (
        <EditorialBanner
          book={items[0].book}
          preset={items[0].preset}
          eyebrow={items[0].eyebrow}
          ctaLabel={items[0].ctaLabel}
          onPress={items[0].onPress}
        />
      )}

      {/* Indicadores discretos de página abaixo do banner */}
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={`Destaque ${activeIndex + 1} de ${items.length}`}
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 6,
          marginTop: 10,
        }}
      >
        {items.map((item, idx) => {
          const active = idx === activeIndex;
          return (
            <View
              key={`${item.book.id}-dot-${idx}`}
              style={{
                width: active ? 16 : 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: active ? accent : c.surface3,
              }}
            />
          );
        })}
      </View>
    </View>
  );
}
