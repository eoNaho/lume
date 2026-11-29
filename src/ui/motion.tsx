import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type EntryExitAnimationFunction,
} from 'react-native-reanimated';

/**
 * Vocabulário de movimento do app. Telas usam estes helpers em vez de inventar animação,
 * assim tudo tem a mesma "mão": mesma curva, mesma duração, mesmo atraso entre itens.
 * Todos respeitam "reduzir movimento" do sistema.
 */

/** Leva um valor até `to` em tempo fixo, sem mola e sem passar do ponto: trocas de posição e volta ao repouso. */
export const settle = (to: number, duration = 180) => {
  'worklet';
  return withTiming(to, { duration, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System });
};

export const STAGGER = 40;

/** Atraso de entrada do item `i`, com teto: listas longas não podem fazer o último esperar segundos. */
export const stagger = (i: number, step = STAGGER, max = 6) => Math.min(i, max) * step;

/** Sobe de baixo para o lugar, com fade. O padrão para qualquer coisa que entra. */
export const rise =
  (delay = 0, dy = 14): EntryExitAnimationFunction =>
  () => {
    'worklet';
    const cfg = { duration: 320, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System };
    return {
      initialValues: { opacity: 0, transform: [{ translateY: dy }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, cfg)),
        transform: [{ translateY: withDelay(delay, withTiming(0, cfg)) }],
      },
    };
  };

/** Cai de cima com um quique curto. Livros chegando na prateleira. */
export const drop =
  (delay = 0): EntryExitAnimationFunction =>
  () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: -40 }, { rotate: '-6deg' }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: 160, reduceMotion: ReduceMotion.System })),
        transform: [
          { translateY: withDelay(delay, withSpring(0, { damping: 16, stiffness: 260, reduceMotion: ReduceMotion.System })) },
          { rotate: withDelay(delay, withSpring('0deg', { damping: 16, stiffness: 260, reduceMotion: ReduceMotion.System })) },
        ],
      },
    };
  };

/** Desliza de lado com leve inclinação. Lombadas abrindo a fileira. */
export const slideIn =
  (from: number, delay = 0): EntryExitAnimationFunction =>
  () => {
    'worklet';
    const cfg = { duration: 340, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System };
    const tilt = from < 0 ? '-6deg' : '6deg';
    return {
      initialValues: { opacity: 0, transform: [{ translateX: from }, { rotate: tilt }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, cfg)),
        transform: [
          { translateX: withDelay(delay, withTiming(0, cfg)) },
          { rotate: withDelay(delay, withTiming('0deg', cfg)) },
        ],
      },
    };
  };

/** Cresce da esquerda para a direita. Tampos de prateleira se desenhando. Use com `transformOrigin: 'left'`. */
export const growX =
  (delay = 0): EntryExitAnimationFunction =>
  () => {
    'worklet';
    const cfg = { duration: 450, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System };
    return {
      initialValues: { transform: [{ scaleX: 0.001 }] },
      animations: { transform: [{ scaleX: withDelay(delay, withTiming(1, cfg)) }] },
    };
  };

/** Entrada de página virando, ancorada na lombada. */
export const pageTurn: EntryExitAnimationFunction = () => {
  'worklet';
  const cfg = { duration: 260, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System };
  return {
    initialValues: { opacity: 0, transform: [{ perspective: 1000 }, { translateX: 40 }, { rotateY: '-22deg' }] },
    animations: {
      opacity: withTiming(1, cfg),
      transform: [{ perspective: 1000 }, { translateX: withTiming(0, cfg) }, { rotateY: withTiming('0deg', cfg) }],
    },
  };
};

interface FlipInProps {
  children: ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}

/** Gira em 3D até ficar de frente. Capa do livro em destaque. */
export function FlipIn({ children, delay = 0, style }: FlipInProps) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(
      delay,
      withTiming(1, { duration: 420, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System }),
    );
  }, [delay, p]);
  const anim = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.3, 1], [0, 1, 1]),
    transform: [
      { perspective: 900 },
      { translateX: interpolate(p.value, [0, 1], [-40, 0]) },
      { rotateY: `${interpolate(p.value, [0, 1], [-80, 0])}deg` },
      { scale: interpolate(p.value, [0, 1], [0.85, 1]) },
    ],
  }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
