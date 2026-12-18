import { useEffect } from 'react';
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
  const count = Math.max(1, options.length);
  // Largura e posição vivem em valores compartilhados: a pílula nunca depende de re-render para saber onde fica,
  // então a primeira medição não "desliza" do zero e a largura não dessincroniza do deslocamento.
  const trackW = useSharedValue(width ?? 0);
  const pos = useSharedValue(index);
  useEffect(() => {
    if (width) trackW.value = width;
  }, [width, trackW]);
  useEffect(() => {
    // Sem sobrepasso: com mola solta a pílula passava do ponto e voltava, parecendo balançar.
    pos.value = withSpring(index, { damping: 28, stiffness: 320, mass: 0.8, overshootClamping: true });
  }, [index, pos]);
  const thumb = useAnimatedStyle(() => {
    const slot = Math.max(0, (trackW.value - 8) / count);
    return { width: slot, opacity: slot > 0 ? 1 : 0, transform: [{ translateX: pos.value * slot }] };
  });
  const onLayout = (e: LayoutChangeEvent) => {
    if (width) return;
    trackW.value = e.nativeEvent.layout.width;
  };
  return (
    <View
      accessibilityRole="tablist"
      onLayout={onLayout}
      style={{ width: width ?? '100%', minHeight: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, padding: 4, flexDirection: 'row' }}
    >
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', top: 4, left: 4, height: 36, borderRadius: 18, backgroundColor: accent }, thumb]}
      />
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
