import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import { haptic } from './haptics';
import { PressableScale } from './Pressable';
import { Text } from './Text';

interface Props {
  options: string[];
  index: number;
  onChange: (i: number) => void;
  width?: number;
}

/** Chave de duas ou mais opções com a pílula deslizando, em vez de trocar de repente. */
export function Segmented({ options, index, onChange, width = 216 }: Props) {
  const { c, accent } = useTheme();
  const [w] = useState(width);
  const slot = (w - 8) / options.length;
  const x = useSharedValue(index * slot);
  useEffect(() => {
    x.value = withSpring(index * slot, { damping: 20, stiffness: 260 });
  }, [index, slot, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      accessibilityRole="tablist"
      style={{ width: w, minHeight: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, padding: 4, flexDirection: 'row' }}
    >
      <Animated.View
        style={[{ position: 'absolute', top: 4, left: 4, width: slot, height: 36, borderRadius: 18, backgroundColor: accent }, thumb]}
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
          style={{ width: slot, minHeight: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text variant="body" weight={700} size={13} color={i === index ? c.onAccent : c.faint}>
            {o}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}
