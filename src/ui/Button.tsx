import { createContext, useContext } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { PressableScale } from './Pressable';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Variant = 'accent' | 'light' | 'surface' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  selected?: boolean;
}

const HEIGHT: Record<Size, number> = { sm: 44, md: 48, lg: 54 };
const PAD: Record<Size, number> = { sm: 14, md: 18, lg: 22 };

/** Botão em pílula. `accent` é a ação principal da tela; use um por tela. */
export function Button({ label, onPress, variant = 'surface', size = 'md', icon, style, accessibilityLabel, selected }: ButtonProps) {
  const { c, accent } = useTheme();
  const bg = variant === 'accent' ? accent : variant === 'light' ? c.text : variant === 'surface' ? c.surface2 : 'transparent';
  const fg = variant === 'accent' ? c.onAccent : variant === 'light' ? c.bg : c.text;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={!onPress}
      accessibilityState={{ disabled: !onPress, selected }}
      hitSlop={size === 'sm' ? 6 : 0}
      style={[
        {
          minHeight: HEIGHT[size],
          paddingVertical: 6,
          paddingHorizontal: PAD[size],
          borderRadius: 999,
          backgroundColor: bg,
          borderWidth: variant === 'ghost' ? 1 : 0,
          borderColor: c.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={size === 'lg' ? 20 : 17} color={fg} filled={icon === 'play'} /> : null}
      <Text variant="body" weight={700} size={size === 'lg' ? 15 : 13} color={fg} maxFontSizeMultiplier={1.3} style={{ flexShrink: 1, textAlign: 'center' }}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Dentro de um menu, o `IconButton` vira uma linha com ícone e texto, em vez de só o ícone. */
export const IconButtonLayout = createContext<(() => void) | null>(null);

interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress?: () => void;
  tone?: 'surface' | 'accent' | 'ghost';
  size?: number;
  filled?: boolean;
  color?: string;
}

/** Botão redondo só com ícone. Sempre com `label` para leitores de tela. */
export function IconButton({ icon, label, onPress, tone = 'surface', size = 44, filled, color }: IconButtonProps) {
  const { c, accent } = useTheme();
  const bg = tone === 'accent' ? accent : tone === 'surface' ? c.surface2 : 'transparent';
  const fg = color ?? (tone === 'accent' ? c.onAccent : c.text);
  const closeMenu = useContext(IconButtonLayout);
  if (closeMenu) {
    return (
      <PressableScale
        onPress={onPress ? () => { closeMenu(); onPress(); } : undefined}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={!onPress}
        style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, borderRadius: 16, backgroundColor: c.surface2 }}
      >
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: bg === 'transparent' ? c.surface3 : bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={18} color={fg} filled={filled} />
        </View>
        <Text variant="body" weight={600} style={{ flex: 1 }}>{label}</Text>
      </PressableScale>
    );
  }
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={label}
      disabled={!onPress}
      accessibilityState={{ disabled: !onPress }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={Math.round(size * 0.45)} color={fg} filled={filled} />
    </PressableScale>
  );
}
