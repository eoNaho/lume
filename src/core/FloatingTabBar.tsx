import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { haptic } from '@/ui/haptics';
import { registry } from './registry';

const PAD = 8;
const THUMB = 48;

/** Barra flutuante. As abas e os ícones vêm do registro, então módulo novo com `tabs` aparece aqui sozinho. */
export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const specs = registry.tabs();
  const [width, setWidth] = useState(0);
  const slot = width ? (width - PAD * 2) / state.routes.length : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    // tempo fixo e sem mola: a mola passava da borda da barra e demorava a assentar quando a tela trocava pesada
    x.value = withTiming(state.index * slot, { duration: 180, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System });
  }, [state.index, slot, x]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View
      onLayout={onLayout}
      style={{
        position: 'absolute',
        left: 18,
        right: 18,
        bottom: insets.bottom + 14,
        height: 66,
        borderRadius: 33,
        backgroundColor: c.surface2,
        borderWidth: 1,
        borderColor: c.border,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: PAD,
        shadowColor: '#000',
        shadowOpacity: 0.5,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
        elevation: 12,
      }}
    >
      {slot > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: PAD + slot / 2 - THUMB / 2,
              top: (66 - 2 - THUMB) / 2,
              width: THUMB,
              height: THUMB,
              borderRadius: THUMB / 2,
              backgroundColor: accent,
            },
            thumb,
          ]}
        />
      ) : null}
      {state.routes.map((route, i) => {
        const spec = specs.find((s) => s.name === route.name);
        const focused = state.index === i;
        return (
          <PressableScale
            key={route.key}
            accessibilityLabel={spec?.title ?? route.name}
            accessibilityState={{ selected: focused }}
            pressedScale={0.88}
            onPress={() => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) {
                haptic.tap();
                navigation.navigate(route.name, route.params);
              }
            }}
            style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={spec?.icon ?? 'home'} size={22} color={focused ? c.onAccent : c.faint} />
          </PressableScale>
        );
      })}
    </View>
  );
}
