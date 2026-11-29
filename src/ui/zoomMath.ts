/** Contas do zoom por pinça, sem React Native, para poder testar. */

export const MIN_SCALE = 1;
export const MAX_SCALE = 4;
/** Abaixo disto, ao soltar, o zoom volta a 1 (evita ficar "quase 1" e travar o toque de virar página). */
export const SNAP_BELOW = 1.08;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const distance = (a: { pageX: number; pageY: number }, b: { pageX: number; pageY: number }) =>
  Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);

/** Escala nova: a inicial vezes quanto os dedos se afastaram, dentro dos limites. */
export function pinchScale(startScale: number, startDist: number, dist: number, max = MAX_SCALE): number {
  if (startDist <= 0) return startScale;
  return clamp(startScale * (dist / startDist), MIN_SCALE, max);
}

/** Quanto dá para arrastar (em px, para cada lado) numa dimensão de `size` px ampliada `scale` vezes. */
export const maxPan = (size: number, scale: number) => Math.max(0, (size * (scale - 1)) / 2);

/** Mantém o deslocamento dentro da imagem ampliada: nunca mostra o vazio além da borda. */
export const clampPan = (offset: number, size: number, scale: number) => {
  const m = maxPan(size, scale);
  return clamp(offset, -m, m);
};
