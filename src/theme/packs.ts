import type { CoverEffect } from './fx';
import type { Palette } from './tokens';

/**
 * Tema = 3 cores + base. A paleta inteira (superfícies, bordas, textos suaves) é DERIVADA delas,
 * então qualquer combinação fica coerente e o arquivo de tema é pequeno. Sem dependência de React Native.
 */
export interface ThemePack {
  id: string;
  name: string;
  base: 'dark' | 'light';
  bg: string;
  text: string;
  accent: string;
  /** Se definido, aplica este efeito de capa junto com o tema. */
  coverEffect?: CoverEffect;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHex = (s: unknown): s is string => typeof s === 'string' && HEX.test(s);

type RGB = [number, number, number];
const toRgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = (c: RGB) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();

/** Mistura `a` com `b`; t=0 devolve a, t=1 devolve b. */
export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste WCAG (1 a 21). */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Cor de texto (clara ou escura) com melhor contraste sobre `bg`. */
export function readableOn(bg: string): string {
  return contrast(bg, '#F5EFE6') >= contrast(bg, '#0E0E0F') ? '#F5EFE6' : '#0E0E0F';
}

export function derivePalette(p: Pick<ThemePack, 'base' | 'bg' | 'text' | 'accent'>): Palette {
  const light = p.base === 'light';
  // Superfícies sobem em direção ao texto (tema escuro clareia, tema claro escurece).
  const step = (t: number) => mix(p.bg, p.text, t);
  return {
    bg: p.bg,
    surface: step(light ? 0.05 : 0.04),
    surface2: step(light ? 0.1 : 0.08),
    surface3: step(light ? 0.18 : 0.15),
    border: step(light ? 0.16 : 0.12),
    text: p.text,
    dim: mix(p.text, p.bg, light ? 0.3 : 0.32),
    faint: mix(p.text, p.bg, light ? 0.22 : 0.4),
    onAccent: readableOn(p.accent),
    overlay: light ? 'rgba(26,24,22,0.35)' : 'rgba(0,0,0,0.6)',
  };
}

export interface ContrastWarning {
  what: string;
  ratio: number;
  min: number;
}

/** Avisa quando uma combinação fica ilegível. Não bloqueia: a pessoa decide. */
export function checkTheme(p: Pick<ThemePack, 'base' | 'bg' | 'text' | 'accent'>): ContrastWarning[] {
  const c = derivePalette(p);
  const checks: [string, string, string, number][] = [
    ['Texto sobre o fundo', c.text, c.bg, 4.5],
    ['Texto suave sobre o fundo', c.dim, c.bg, 4.5],
    ['Texto sobre os cartões', c.text, c.surface2, 4.5],
    ['Destaque sobre o fundo', p.accent, c.bg, 3],
    ['Texto dos botões de destaque', c.onAccent, p.accent, 4.5],
  ];
  return checks
    .map(([what, fg, bg, min]) => ({ what, ratio: Math.round(contrast(fg, bg) * 10) / 10, min }))
    .filter((r) => r.ratio < r.min);
}

export const BUILTIN_THEMES: ThemePack[] = [
  { id: 'builtin:vhs-noite', name: 'Noite de locadora', base: 'dark', bg: '#0C0809', text: '#EFE3D2', accent: '#C8372D', coverEffect: 'vhs' },
  { id: 'builtin:neon-azul', name: 'Fita azul', base: 'dark', bg: '#070B14', text: '#DCE6F5', accent: '#E8B84A', coverEffect: 'vhs' },
  { id: 'builtin:floresta', name: 'Floresta', base: 'dark', bg: '#08100C', text: '#E2EADB', accent: '#9CCB6B', coverEffect: 'paper' },
  { id: 'builtin:papel-velho', name: 'Papel velho', base: 'light', bg: '#EFE6D2', text: '#2A2118', accent: '#A8231C', coverEffect: 'paper' },
  { id: 'builtin:grafite', name: 'Grafite', base: 'dark', bg: '#121214', text: '#E8E8EA', accent: '#C8C8D0', coverEffect: 'matte' },
];

const MAX_NAME = 32;

/** Formato do arquivo de tema: `.lumetheme.json`. */
export function exportTheme(p: ThemePack): string {
  const { name, base, bg, text, accent, coverEffect } = p;
  return JSON.stringify({ lumeTheme: 1, name, base, bg, text, accent, ...(coverEffect ? { coverEffect } : {}) }, null, 2);
}

const EFFECTS = ['none', 'matte', 'paper', 'vhs'];

/** Lê e valida um arquivo de tema. Lança Error com mensagem em português. O id é gerado por quem chama. */
export function parseTheme(json: string): Omit<ThemePack, 'id'> {
  if (json.length > 4000) throw new Error('Arquivo grande demais para ser um tema.');
  let o: unknown;
  try {
    o = JSON.parse(json);
  } catch {
    throw new Error('Isto não é um arquivo de tema (JSON inválido).');
  }
  const t = o as Record<string, unknown>;
  if (!t || typeof t !== 'object' || t.lumeTheme !== 1) throw new Error('Isto não é um tema do Lume.');
  if (typeof t.name !== 'string' || !t.name.trim()) throw new Error('O tema não tem nome.');
  if (t.base !== 'dark' && t.base !== 'light') throw new Error('Base do tema deve ser "dark" ou "light".');
  for (const k of ['bg', 'text', 'accent'] as const) if (!isHex(t[k])) throw new Error(`Cor "${k}" inválida. Use o formato #RRGGBB.`);
  if (t.coverEffect !== undefined && !EFFECTS.includes(t.coverEffect as string)) throw new Error('Efeito de capa desconhecido.');
  return {
    name: t.name.trim().slice(0, MAX_NAME),
    base: t.base,
    bg: t.bg as string,
    text: t.text as string,
    accent: t.accent as string,
    ...(t.coverEffect ? { coverEffect: t.coverEffect as CoverEffect } : {}),
  };
}

export function findTheme(id: string | undefined, custom: readonly ThemePack[]): ThemePack | undefined {
  if (!id) return undefined;
  return BUILTIN_THEMES.find((t) => t.id === id) ?? custom.find((t) => t.id === id);
}
