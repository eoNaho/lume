import { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

/**
 * Barra de posição: toque ou arraste para ir a um ponto. Para leitor de tela, é "ajustável":
 * deslizar para cima/baixo avança 30 s ou volta 15 s.
 */
export function SeekBar(props: {
  value: number;
  total: number;
  label: string;
  valueText: string;
  onSeek: (seconds: number) => void;
  step: { back: number; forward: number };
}) {
  const { c, accent } = useTheme();
  const { value, total, label, valueText, onSeek, step } = props;
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const toSeconds = (x: number) => (width > 0 && total > 0 ? total * Math.min(1, Math.max(0, x / width)) : 0);
  const shown = drag ?? value;
  const ratio = total > 0 ? Math.min(1, Math.max(0, shown / total)) : 0;

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: valueText }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onSeek(value + (e.nativeEvent.actionName === 'increment' ? step.forward : -step.back))}
      onStartShouldSetResponder={() => total > 0}
      onMoveShouldSetResponder={() => total > 0}
      onResponderGrant={(e) => setDrag(toSeconds(e.nativeEvent.locationX))}
      onResponderMove={(e) => setDrag(toSeconds(e.nativeEvent.locationX))}
      onResponderRelease={(e) => {
        const s = toSeconds(e.nativeEvent.locationX);
        setDrag(null);
        onSeek(s);
      }}
      onResponderTerminate={() => setDrag(null)}
      style={{ height: 44, justifyContent: 'center' }}
    >
      <View pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: c.surface3 }}>
        <View style={{ height: 4, borderRadius: 2, width: `${ratio * 100}%`, backgroundColor: accent }} />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: Math.max(0, ratio * width - (drag !== null ? 10 : 7)),
          width: drag !== null ? 20 : 14,
          height: drag !== null ? 20 : 14,
          borderRadius: 10,
          backgroundColor: accent,
        }}
      />
    </View>
  );
}
