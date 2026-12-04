import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/useTheme';
import { useT } from '@/core/i18n';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { settle } from '@/ui/motion';
import { haptic } from '@/ui/haptics';
import { edgePad, FLOAT_MARGIN } from '@/ui/layout';
import { registry } from './registry';
import { Slot } from './Slot';

const PAD = 8;
const THUMB = 48;

/** Barra flutuante. As abas e os ícones vêm do registro, então módulo novo com `tabs` aparece aqui sozinho. */
export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const { c, accent } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const specs = registry.tabs();
  const [width, setWidth] = useState(0);
  const slot = width ? (width - PAD * 2) / state.routes.length : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    // tempo fixo e sem mola: a mola passava da borda da barra e demorava a assentar quando a tela trocava pesada
    x.value = settle(state.index * slot);
  }, [state.index, slot, x]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const barBottom = Math.max(insets.bottom, 8) + 14;

  return (
    <>
    <Slot name="tabs.above" props={{ bottom: barBottom + 66 + 8 }} />
    <View
      onLayout={onLayout}
      accessibilityRole="tablist"
      style={{
        position: 'absolute',
        left: edgePad(insets.left, FLOAT_MARGIN),
        right: edgePad(insets.right, FLOAT_MARGIN),
        bottom: barBottom,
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
        const label = spec?.titleKey ? t(spec.titleKey) : (spec?.title ?? route.name);
        const focused = state.index === i;
        return (
          <PressableScale
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityHint={focused ? t('common.a11y.currentTab') : t('common.a11y.openTab', { name: label })}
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
    </>
  );
}
