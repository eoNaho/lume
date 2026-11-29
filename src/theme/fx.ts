/**
 * Efeitos de desgaste para capas e lombadas, gerados por código e DETERMINÍSTICOS: o mesmo livro
 * sempre tem os mesmos riscos e manchas (a semente vem do id). Sem imagens, sem rede, e funciona
 * em qualquer tamanho. Este arquivo não depende de React Native para poder ser testado em Node.
 */

export type CoverEffect = 'none' | 'matte' | 'paper' | 'vhs';
export type FxKind = 'cover' | 'spine';

export const COVER_EFFECTS: { id: CoverEffect; label: string; hint: string }[] = [
  { id: 'none', label: 'Nenhum', hint: 'Capa limpa' },
  { id: 'matte', label: 'Fosco', hint: 'Brilho suave nas bordas' },
  { id: 'paper', label: 'Papel', hint: 'Grão e uma dobra leve' },
  { id: 'vhs', label: 'Fita VHS', hint: 'Riscos, vinco e desgaste' },
];

export type Shape =
  | { t: 'circle'; cx: number; cy: number; r: number; fill: string; o: number }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string; o: number }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: string; o: number; sw: number }
  | { t: 'rect'; x: number; y: number; w: number; h: number; fill: string; o: number }
  | { t: 'poly'; points: string; fill: string; o: number };

export interface FxResult {
  shapes: Shape[];
  /** Brilho diagonal (0 = sem). */
  sheen: number;
}

export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: gerador pequeno e rápido. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WHITE = '#FFFFFF';
const BLACK = '#000000';
const r2 = (n: number) => Math.round(n * 100) / 100;

function speckles(rand: () => number, w: number, h: number, n: number, unit: number, out: Shape[]) {
  for (let i = 0; i < n; i++) {
    out.push({
      t: 'circle',
      cx: r2(rand() * w),
      cy: r2(rand() * h),
      r: r2(unit * (0.25 + rand() * 0.9)),
      fill: rand() < 0.62 ? WHITE : BLACK,
      o: r2(0.1 + rand() * 0.4),
    });
  }
}

function scratches(rand: () => number, w: number, h: number, n: number, unit: number, out: Shape[]) {
  for (let i = 0; i < n; i++) {
    const long = rand() < 0.6;
    const len = (long ? 0.25 + rand() * 0.65 : 0.04 + rand() * 0.14) * h;
    const x = rand() * w;
    const y = rand() * (h - len);
    const tilt = long ? (rand() - 0.5) * 0.28 : (rand() - 0.5) * 2.2; // rad: longos quase verticais, curtos soltos
    out.push({
      t: 'line',
      x1: r2(x),
      y1: r2(y),
      x2: r2(x + Math.sin(tilt) * len),
      y2: r2(y + Math.cos(tilt) * len),
      stroke: rand() < 0.75 ? WHITE : BLACK,
      o: r2(0.12 + rand() * 0.3),
      sw: r2(unit * (0.35 + rand() * 0.5)),
    });
  }
}

function crease(rand: () => number, w: number, h: number, unit: number, out: Shape[]) {
  const y = h * (0.25 + rand() * 0.5);
  const slope = (rand() - 0.5) * h * 0.06;
  out.push({ t: 'line', x1: 0, y1: r2(y), x2: r2(w), y2: r2(y + slope), stroke: BLACK, o: 0.34, sw: r2(unit * 0.9) });
  out.push({ t: 'line', x1: 0, y1: r2(y + unit * 1.1), x2: r2(w), y2: r2(y + slope + unit * 1.1), stroke: WHITE, o: 0.26, sw: r2(unit * 0.7) });
}

function cornerWear(rand: () => number, w: number, h: number, out: Shape[]) {
  const s = Math.min(w, h) * (0.1 + rand() * 0.08);
  const c = Math.floor(rand() * 4);
  const pts = [
    `0,0 ${r2(s)},0 0,${r2(s)}`,
    `${w},0 ${r2(w - s)},0 ${w},${r2(s)}`,
    `0,${h} ${r2(s)},${h} 0,${r2(h - s)}`,
    `${w},${h} ${r2(w - s)},${h} ${w},${r2(h - s)}`,
  ][c];
  out.push({ t: 'poly', points: pts, fill: '#E9E2D6', o: 0.34 });
}

/** Faixas claras ao longo das bordas: o "branco" do papel aparecendo onde a capa roçou. */
function edgeWear(w: number, h: number, unit: number, out: Shape[]) {
  for (let i = 0; i < 3; i++) {
    const o = [0.16, 0.09, 0.04][i];
    const t = unit * (1.1 + i * 1.4);
    out.push({ t: 'rect', x: 0, y: 0, w: r2(t), h, fill: WHITE, o });
    out.push({ t: 'rect', x: r2(w - t), y: 0, w: r2(t), h, fill: WHITE, o });
    out.push({ t: 'rect', x: 0, y: 0, w, h: r2(t * 0.7), fill: WHITE, o: o * 0.8 });
    out.push({ t: 'rect', x: 0, y: r2(h - t * 0.7), w, h: r2(t * 0.7), fill: BLACK, o: o * 1.4 });
  }
}

export function generateFx(effect: CoverEffect, kind: FxKind, width: number, height: number, seedKey: string): FxResult {
  const w = Math.max(8, width);
  const h = Math.max(8, height);
  const rand = rng(hashSeed(`${effect}:${kind}:${seedKey}`));
  const unit = Math.max(0.6, Math.min(w, kind === 'spine' ? w * 2 : w) / 100); // 1 "ponto" proporcional ao tamanho
  const shapes: Shape[] = [];

  if (effect === 'none') return { shapes, sheen: 0 };

  if (effect === 'matte') {
    shapes.push({ t: 'rect', x: 0, y: 0, w, h: r2(unit * 1.2), fill: WHITE, o: 0.16 });
    shapes.push({ t: 'rect', x: 0, y: 0, w: r2(unit * 1.2), h, fill: WHITE, o: 0.08 });
    return { shapes, sheen: 0.1 };
  }

  if (effect === 'paper') {
    shapes.push({ t: 'rect', x: 0, y: 0, w, h, fill: '#C9B896', o: 0.07 });
    speckles(rand, w, h, kind === 'spine' ? 30 : 70, unit * 0.9, shapes);
    crease(rand, w, h, unit * 0.7, shapes);
    return { shapes, sheen: 0.06 };
  }

  // vhs: capa de locadora, muito manuseada
  shapes.push({ t: 'rect', x: 0, y: 0, w, h, fill: '#A8905F', o: 0.08 }); // envelhecida
  for (let i = 0; i < 3; i++) {
    shapes.push({ t: 'ellipse', cx: r2(rand() * w), cy: r2(rand() * h), rx: r2(w * (0.15 + rand() * 0.3)), ry: r2(h * (0.04 + rand() * 0.1)), fill: BLACK, o: r2(0.06 + rand() * 0.08) });
  }
  edgeWear(w, h, unit, shapes);
  speckles(rand, w, h, kind === 'spine' ? 45 : 95, unit * 0.9, shapes);
  scratches(rand, w, h, kind === 'spine' ? 8 : 13, unit, shapes);
  crease(rand, w, h, unit, shapes);
  cornerWear(rand, w, h, shapes);
  return { shapes, sheen: 0.13 };
}

/**
 * Quantas formas vale desenhar numa capa deste tamanho. Cada forma vira um nó SVG nativo; o VHS completo
 * tem 127, e uma tela com uma dúzia de capas pequenas travava a montagem. Capa miúda não mostra o detalhe mesmo.
 */
export function fxBudget(width: number): number {
  if (width <= 90) return 24;
  if (width <= 130) return 44;
  return Infinity; // capa grande (detalhe do livro) fica completa
}

/** Reduz a lista a no máximo `budget` itens, escolhidos a intervalos iguais: o mesmo livro sempre fica com as mesmas formas. */
export function thin<T>(items: readonly T[], budget: number): T[] {
  if (items.length <= budget) return items.slice();
  const step = items.length / budget;
  return Array.from({ length: budget }, (_, i) => items[Math.floor(i * step)]);
}
