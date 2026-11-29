import { useRef, type ReactNode } from 'react';
import { View, type GestureResponderEvent, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SNAP_BELOW, clampPan, distance, pinchScale } from './zoomMath';

interface Props {
  children: ReactNode;
  /** Toque simples sem zoom. `x` vai de 0 (borda esquerda) a 1 (direita). Com zoom, o toque não faz nada. */
  onTap?: (x: number) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Amplia o conteúdo com pinça (dois dedos) e arrasta com um dedo quando ampliado.
 * Usa os eventos de toque do próprio React Native: não depende de biblioteca de gestos.
 * Ao soltar perto de 1x a imagem volta ao lugar. Ampliado, o toque não vira página: junte os dedos para voltar a 1x.
 */
export function ZoomView({ children, onTap, style }: Props) {
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const size = useRef({ w: 1, h: 1 });
  const g = useRef({ pinching: false, moved: false, t: 0, x: 0, y: 0, startDist: 0, startScale: 1, startTx: 0, startTy: 0 });

  const anim = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  const ease = { duration: 160, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System };

  const onGrant = (e: GestureResponderEvent) => {
    const n = e.nativeEvent;
    g.current = { ...g.current, pinching: false, moved: false, t: Date.now(), x: n.pageX, y: n.pageY, startTx: tx.value, startTy: ty.value };
  };

  const onMove = (e: GestureResponderEvent) => {
    const touches = e.nativeEvent.touches;
    const s = g.current;
    if (touches.length >= 2) {
      const d = distance(touches[0], touches[1]);
      if (!s.pinching) {
        s.pinching = true;
        s.startDist = d;
        s.startScale = scale.value;
      }
      s.moved = true;
      const next = pinchScale(s.startScale, s.startDist, d);
      scale.value = next;
      tx.value = clampPan(tx.value, size.current.w, next);
      ty.value = clampPan(ty.value, size.current.h, next);
      return;
    }
    if (s.pinching) return; // um dedo saiu no meio da pinça: espera soltar tudo
    const dx = e.nativeEvent.pageX - s.x;
    const dy = e.nativeEvent.pageY - s.y;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) s.moved = true;
    if (scale.value > 1) {
      tx.value = clampPan(s.startTx + dx, size.current.w, scale.value);
      ty.value = clampPan(s.startTy + dy, size.current.h, scale.value);
    }
  };

  const onRelease = (e: GestureResponderEvent) => {
    const s = g.current;
    if (scale.value < SNAP_BELOW) {
      scale.value = withTiming(1, ease);
      tx.value = withTiming(0, ease);
      ty.value = withTiming(0, ease);
    }
    if (!s.moved && Date.now() - s.t < 280 && scale.value < SNAP_BELOW) onTap?.(e.nativeEvent.pageX / size.current.w);
    s.pinching = false;
  };

  return (
    <View
      style={[{ flex: 1, overflow: 'hidden' }, style]}
      onLayout={(e: LayoutChangeEvent) => (size.current = { w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 })}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={onGrant}
      onResponderMove={onMove}
      onResponderRelease={onRelease}
      onResponderTerminate={onRelease}
    >
      <Animated.View style={[{ flex: 1 }, anim]}>{children}</Animated.View>
    </View>
  );
}
