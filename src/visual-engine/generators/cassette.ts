/**
 * Fita cassete em pé na prateleira (audiolivros): a caixa vista de frente, girada para ficar na vertical como as
 * lombadas. Etiqueta com o título, janela com os dois carretéis e a abertura do cabeçote na borda direita.
 * A fita nos carretéis mostra o quanto já foi ouvido: o de cima esvazia, o de baixo enche.
 * Puro (só números), testado em `test/cassette.test.ts`; quem desenha é `CassetteSpine`.
 */

/** Proporção da fita compacta (63,8 × 100,4 mm). */
export const CASSETTE_RATIO = 0.635;

/** Plásticos: preto, fumê e creme. Cor de objeto, não de tela (como as capas). */
export const CASSETTE_SHELLS = [
  { body: '#1E1C1B', edge: '#3A3634', screw: '#77706A' },
  { body: '#3B3936', edge: '#5A5652', screw: '#9C958D' },
  { body: '#D8D0C1', edge: '#B8AE9C', screw: '#8A8172' },
] as const;

export interface CassetteGeometry {
  shell: { x: number; y: number; w: number; h: number; r: number };
  label: { x: number; y: number; w: number; h: number; r: number };
  /** Faixa colorida da etiqueta, à esquerda. */
  stripe: { x: number; y: number; w: number; h: number };
  /** Área do título (texto vertical). */
  title: { cx: number; cy: number; length: number };
  window: { x: number; y: number; w: number; h: number; r: number };
  reels: { cx: number; cy: number; hub: number; tape: number }[];
  /** Abertura do cabeçote: trapézio na borda direita. */
  head: [number, number][];
  screws: { cx: number; cy: number; r: number }[];
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Tamanho da fita dentro da mesma faixa de altura das lombadas (um pouco mais baixa que os livros). */
export function cassetteSize(minHeight: number, maxHeight: number, rand: number) {
  const h = Math.round(minHeight * 0.8 + clamp01(rand) * (maxHeight - minHeight) * 0.25);
  return { width: Math.round(h * CASSETTE_RATIO), height: h };
}

export function cassetteGeometry(x: number, y: number, w: number, h: number, progress: number): CassetteGeometry {
  const p = clamp01(progress);
  const headDepth = Math.max(6, w * 0.16);
  const pad = Math.max(3, w * 0.07);
  const label = { x: x + pad, y: y + pad * 1.4, w: w - pad - headDepth - pad * 0.6, h: h - pad * 2.8, r: Math.max(1.5, w * 0.04) };
  const stripe = { x: label.x + label.w * 0.1, y: label.y + 3, w: Math.max(2, label.w * 0.07), h: label.h - 6 };
  const win = { w: label.w * 0.36, h: label.h * 0.5, x: 0, y: 0, r: Math.max(2, label.w * 0.1) };
  win.x = label.x + label.w - win.w - label.w * 0.1;
  win.y = label.y + (label.h - win.h) / 2;
  const cx = win.x + win.w / 2;
  const hub = win.w * 0.2;
  // fita: do cubo até quase a borda da janela; o de cima tem o que falta ouvir, o de baixo o que já foi
  const maxTape = Math.min(win.w * 0.62, win.h * 0.27);
  const tape = (amount: number) => hub + (maxTape - hub) * amount;
  const reels = [
    { cx, cy: win.y + win.h * 0.27, hub, tape: tape(1 - p) },
    { cx, cy: win.y + win.h * 0.73, hub, tape: tape(p) },
  ];
  const titleLeft = stripe.x + stripe.w + 2;
  const titleRight = win.x - 2;
  const right = x + w;
  const head: [number, number][] = [
    [right, y + h * 0.24],
    [right - headDepth, y + h * 0.32],
    [right - headDepth, y + h * 0.68],
    [right, y + h * 0.76],
  ];
  const s = Math.max(1.2, w * 0.03);
  const screws = [
    { cx: x + pad * 0.6, cy: y + pad * 0.7, r: s },
    { cx: right - pad * 0.6, cy: y + pad * 0.7, r: s },
    { cx: x + pad * 0.6, cy: y + h - pad * 0.7, r: s },
    { cx: right - pad * 0.6, cy: y + h - pad * 0.7, r: s },
    { cx: (label.x + win.x) / 2, cy: y + h - pad * 0.7, r: s },
  ];
  return {
    shell: { x, y, w, h, r: Math.max(2, w * 0.06) },
    label,
    stripe,
    title: { cx: (titleLeft + titleRight) / 2, cy: label.y + label.h / 2, length: label.h - 10 },
    window: win,
    reels,
    head,
    screws,
  };
}
