import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import { haptic } from './haptics';
import { PressableScale } from './Pressable';
import { Text } from './Text';

interface Props {
  options: string[];
  index: number;
  onChange: (i: number) => void;
  /** Largura fixa; sem isso a chave preenche o pai. */
  width?: number;
}

/** Chave de duas ou mais opções com a pílula deslizando, em vez de trocar de repente. */
export function Segmented({ options, index, onChange, width }: Props) {
  const { c, accent } = useTheme();
  const [measured, setMeasured] = useState(width ?? 0);
  const track = width ?? measured;
  const slot = options.length && track ? (track - 8) / options.length : 0;
  const x = useSharedValue(index * slot);
  useEffect(() => {
    x.value = withSpring(index * slot, { damping: 20, stiffness: 260 });
  }, [index, slot, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const onLayout = (e: LayoutChangeEvent) => {
    if (width) return;
    setMeasured(e.nativeEvent.layout.width);
  };
  return (
    <View
      accessibilityRole="tablist"
      onLayout={onLayout}
      style={{ width: width ?? '100%', minHeight: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, padding: 4, flexDirection: 'row' }}
    >
      {slot > 0 ? (
        <Animated.View
          style={[{ position: 'absolute', top: 4, left: 4, width: slot, height: 36, borderRadius: 18, backgroundColor: accent }, thumb]}
        />
      ) : null}
      {options.map((o, i) => (
        <PressableScale
          key={o}
          pressedScale={0.97}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === index }}
          onPress={() => {
            if (i !== index) haptic.tap();
            onChange(i);
          }}
          style={{ flex: 1, minHeight: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="body" weight={700} size={13} color={i === index ? c.onAccent : c.faint} numberOfLines={1}>
            {o}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

/** Pílula de filtro: selecionada inverte texto/fundo, borda sempre presente para não deslocar. */
export function ChoiceChip({
  label,
  selected,
  onPress,
  style,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        {
          minHeight: 44,
          paddingHorizontal: 16,
          borderRadius: 22,
          justifyContent: 'center',
          backgroundColor: selected ? c.text : c.surface2,
          borderWidth: 1,
          borderColor: selected ? c.text : c.border,
        },
        style,
      ]}
    >
      <Text variant="body" weight={700} size={13} color={selected ? c.bg : c.text} numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}
