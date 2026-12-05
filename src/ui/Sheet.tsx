import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, View } from 'react-native';
import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from './Button';
import { edgePad } from './layout';
import { Text } from './Text';

/** Folha que sobe de baixo (Modal nativo). Fecha tocando fora ou no botão voltar do Android. */
export function Sheet({
  open,
  onClose,
  title,
  headerRight,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  headerRight?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const dismissPan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 6 && gesture.dy > Math.abs(gesture.dx) * 1.2,
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dy > 72 || gesture.vy > 0.8) onClose();
    },
  }), [onClose]);
  return (
    <Modal visible={open} transparent animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessible={false} importantForAccessibility="no" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            padding: 20,
            paddingLeft: edgePad(insets.left, 20),
            paddingRight: edgePad(insets.right, 20),
            paddingBottom: insets.bottom + 20,
            gap: 12,
            maxHeight: '80%',
            borderWidth: 1,
            borderColor: c.surface3,
          }}
        >
          <View {...dismissPan.panHandlers} accessible={false} style={{ alignSelf: 'center', width: 64, height: 28, marginTop: -10, marginBottom: -6, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.surface3 }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text variant="headline" accessibilityRole="header" size={24} maxFontSizeMultiplier={0} style={{ flex: 1 }}>{title}</Text>
            {headerRight ?? <IconButton icon="close" label={t('common.a11y.close')} tone="ghost" onPress={onClose} />}
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
