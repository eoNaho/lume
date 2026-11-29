import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';

const OUT = { duration: 1100, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System };

interface BarProps {
  /** 0 a 1. */
  value: number;
  height?: number;
  color?: string;
  track?: string;
  delay?: number;
}

/** Barra que se preenche da esquerda para a direita ao aparecer e quando o valor muda. */
export function ProgressBar({ value, height = 8, color, track, delay = 350 }: BarProps) {
  const { c, accent } = useTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withTiming(Math.max(0, Math.min(1, value)), OUT));
  }, [value, delay, p]);
  const fill = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track ?? c.surface3, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', borderRadius: height, backgroundColor: color ?? accent }, fill]} />
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface RingProps {
  value: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
}

/** Anel de progresso que se desenha ao aparecer. */
export function Ring({ value, size = 116, stroke = 12, children }: RingProps) {
  const { c, accent } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(250, withTiming(Math.max(0, Math.min(1, value)), { ...OUT, duration: 1500 }));
  }, [value, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circ * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surface3} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          animatedProps={props}
          fill="none"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      {children}
    </View>
  );
}
