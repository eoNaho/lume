import type { ReactElement, ReactNode } from 'react';
import { ScrollView, View, type RefreshControlProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/useTheme';
import { rise, stagger } from './motion';
import { useTabChrome } from '@/core/tabChrome';
import { edgePad, TAB_BAR_SPACE } from './layout';

interface ScreenProps {
  children: ReactNode;
  /** Sol vermelho translúcido ao fundo, vindo da referência visual. */
  glow?: 'left' | 'right';
  scroll?: boolean;
  /** Reserva espaço para a barra de abas flutuante. */
  tabBar?: boolean;
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Puxar para atualizar: `<RefreshControl ... />`. */
  refreshControl?: ReactElement<RefreshControlProps>;
}

const isPureBlack = (hex: string) => hex.toLowerCase() === '#000000';

/** Base de toda tela: fundo do tema (preto de verdade no AMOLED), área segura e rolagem. */
export function Screen({ children, glow, scroll = true, tabBar = false, padded = true, contentStyle, refreshControl }: ScreenProps) {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const chromeExtra = useTabChrome((s) => s.extra);
  const content: StyleProp<ViewStyle> = [
    {
      paddingTop: insets.top + 12,
      paddingBottom: (tabBar ? TAB_BAR_SPACE + chromeExtra : 28) + insets.bottom,
      paddingLeft: padded ? edgePad(insets.left) : Math.max(insets.left, 0),
      paddingRight: padded ? edgePad(insets.right) : Math.max(insets.right, 0),
    },
    contentStyle,
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* no AMOLED o fundo é preto de verdade (pixels apagados): o brilho colorido acenderia justamente os pixels que deveriam ficar desligados */}
      {glow && !isPureBlack(c.bg) ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 90,
            [glow]: -140,
            width: 300,
            height: 300,
            borderRadius: 150,
            backgroundColor: accent,
            opacity: 0.12,
          }}
        />
      ) : null}
      {scroll ? (
        <ScrollView contentContainerStyle={content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
    </View>
  );
}

/** Duas colunas iguais: cada filho ocupa metade da linha, com recuo interno no lugar de `48.5%`. */
export function TwoUp({ children }: { children: ReactNode }) {
  const items = Array.isArray(children) ? children : [children];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
      {items.map((child, i) => (
        <View key={i} style={{ width: '50%', padding: 4 }}>{child}</View>
      ))}
    </View>
  );
}

/** Entrada escalonada: `<Reveal i={0}>`, `<Reveal i={1}>`... cada um 40 ms depois do anterior (no máximo 6 degraus). */
export function Reveal({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={rise(stagger(i))} style={style}>
      {children}
    </Animated.View>
  );
}
