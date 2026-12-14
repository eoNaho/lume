import { useEffect } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { useTheme } from '@/theme/useTheme';
import { PressableScale } from './Pressable';
import { Text } from './Text';
import { useTabChrome } from '@/core/tabChrome';
import { edgePad, FLOAT_MARGIN } from './layout';
import { rise } from './motion';

interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const useToasts = create<{ current: ToastItem | null }>(() => ({ current: null }));
let next = 1;

/** Aviso curto no pé da tela, com uma ação opcional (ex.: Desfazer). Some sozinho em 5 s. */
export const toast = {
  show(message: string, action?: { label: string; onPress: () => void }) {
    useToasts.setState({ current: { id: next++, message, actionLabel: action?.label, onAction: action?.onPress } });
  },
  hide() {
    useToasts.setState({ current: null });
  },
};

/** Montado uma vez no AppShell. */
export function ToastHost() {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const chromeExtra = useTabChrome((s) => s.extra);
  const t = useToasts((s) => s.current);

  useEffect(() => {
    if (!t) return;
    const timer = setTimeout(toast.hide, 5000);
    return () => clearTimeout(timer);
  }, [t]);

  if (!t) return null;
  return (
    <Animated.View
      key={t.id}
      entering={rise(0, 12)}
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', left: edgePad(insets.left, FLOAT_MARGIN), right: edgePad(insets.right, FLOAT_MARGIN), bottom: insets.bottom + 96 + chromeExtra }}
    >
      <View
        style={{
          minHeight: 52,
          borderRadius: 26,
          paddingLeft: 20,
          paddingRight: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: c.surface3,
          borderWidth: 1,
          borderColor: c.border,
        }}
      >
        <Text variant="body" weight={600} style={{ flex: 1 }} numberOfLines={2}>{t.message}</Text>
        {t.onAction ? (
          <PressableScale
            accessibilityLabel={t.actionLabel}
            onPress={() => {
              toast.hide();
              t.onAction?.();
            }}
            style={{ minWidth: 44, height: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text variant="body" weight={800} color={accent}>{t.actionLabel}</Text>
          </PressableScale>
        ) : null}
      </View>
    </Animated.View>
  );
}
