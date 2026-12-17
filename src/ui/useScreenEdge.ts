import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { edgePad } from './layout';

/** Recuo lateral que `Screen` aplica; faixas que sangram até a borda usam este valor como margem negativa. */
export function useScreenEdge() {
  const insets = useSafeAreaInsets();
  return { left: edgePad(insets.left), right: edgePad(insets.right) };
}
