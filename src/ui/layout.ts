import { useSafeAreaInsets } from 'react-native-safe-area-context';
/** Espaço que as telas de aba reservam embaixo para a barra flutuante não cobrir o conteúdo. */
export const TAB_BAR_SPACE = 110;
/** Recuo lateral para manter texto e controles afastados das bordas curvas. */
export const SCREEN_PADDING = 24;
/**
 * O Android quase nunca informa inseto esquerdo/direito em tela curva.
 * Este mínimo afasta texto, botões e a barra flutuante do vidro.
 */
export const CURVE_INSET = 12;
/** Distância extra da barra flutuante e dos toasts até a borda. */
export const FLOAT_MARGIN = 12;

/** Recuo lateral que `Screen` aplica; faixas que sangram até a borda usam este valor como margem negativa. */
export function useScreenEdge() {
  const insets = useSafeAreaInsets();
  return { left: edgePad(insets.left), right: edgePad(insets.right) };
}

/** Soma o inseto do sistema com o recuo do app, sem deixar a curva da tela cobrir o conteúdo. */
export function edgePad(safeInset: number, extra = SCREEN_PADDING) {
  return Math.max(0, safeInset, CURVE_INSET) + extra;
}
