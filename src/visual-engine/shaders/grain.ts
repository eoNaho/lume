import { Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';

/**
 * Converte hex #RRGGBB em tupla RGB normalizada [0..1, 0..1, 0..1] para uniformes SkSL.
 */
export function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.1, 0.1, 0.1];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0.1,
    Number.isFinite(g) ? g : 0.1,
    Number.isFinite(b) ? b : 0.1,
  ];
}

/**
 * 1. Shader de Papel (base opaca granulada — Spec v1.0, seção 08).
 * Escala fixada via `pixelScale` para evitar cintilação durante animações.
 */
const PAPER_GRAIN_SKSL = `
uniform float3 baseColor;
uniform float intensity;
uniform float seed;
uniform float pixelScale;

float hash21(float2 p) {
  return fract(sin(dot(p, float2(12.9898, 78.233)) + seed) * 43758.5453);
}

half4 main(float2 xy) {
  float2 p = floor(xy * pixelScale);
  float fine = (hash21(p) - 0.5) * intensity;
  // Micro-fibra horizontal muito sutil de papel algodão
  float fiber = (hash21(float2(floor(p.x * 0.25), p.y)) - 0.5) * (intensity * 0.35);
  float3 col = clamp(baseColor + (fine + fiber), 0.0, 1.0);
  return half4(col, 1.0);
}
`;

/**
 * 2. Shader de Hardcover (fibras cruzadas / bookcloth weave — Spec seção 08).
 */
const HARDCOVER_WEAVE_SKSL = `
uniform float3 baseColor;
uniform float intensity;
uniform float seed;
uniform float pixelScale;

float hash21(float2 p) {
  return fract(sin(dot(p, float2(12.9898, 78.233)) + seed) * 43758.5453);
}

half4 main(float2 xy) {
  float2 p = xy * pixelScale;
  // Trama cruzada fina (warp & weft) típica de capa dura encadernada em linho/percalina
  float warp = sin(p.x * 1.55) * 0.5;
  float weft = sin(p.y * 1.55 + 1.1) * 0.5;
  float weave = (warp * weft) * intensity * 0.9;
  float grain = (hash21(floor(p)) - 0.5) * intensity * 0.65;
  float3 col = clamp(baseColor + (weave + grain), 0.0, 1.0);
  return half4(col, 1.0);
}
`;

/**
 * 3. Shader de Couro (ruído irregular em duas escalas + brilho baixo — Spec seção 08).
 */
const LEATHER_SKSL = `
uniform float3 baseColor;
uniform float intensity;
uniform float seed;
uniform float pixelScale;

float hash21(float2 p) {
  return fract(sin(dot(p, float2(127.1, 311.7)) + seed) * 43758.5453123);
}

float vnoise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  float2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + float2(1.0, 0.0));
  float c = hash21(i + float2(0.0, 1.0));
  float d = hash21(i + float2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

half4 main(float2 xy) {
  float2 p = xy * pixelScale;
  // Duas escalas orgânicas: poros grossos + grão fino irregular de couro encadernado
  float coarse = vnoise(p * 0.14) - 0.5;
  float medium = vnoise(p * 0.42 + float2(13.7, 7.3)) - 0.5;
  float fine = (hash21(floor(p)) - 0.5) * 0.35;
  float bump = (coarse * 0.9 + medium * 0.6 + fine) * intensity;
  float3 col = clamp(baseColor + bump, 0.0, 1.0);
  return half4(col, 1.0);
}
`;

/**
 * 4. Shader de Overlay de Grain Transparente (para sobrepor em banners e tecido sem apagar gradientes).
 */
const GRAIN_OVERLAY_SKSL = `
uniform float intensity;
uniform float seed;
uniform float pixelScale;

float hash21(float2 p) {
  return fract(sin(dot(p, float2(12.9898, 78.233)) + seed) * 43758.5453);
}

half4 main(float2 xy) {
  float n = hash21(floor(xy * pixelScale));
  float v = n > 0.5 ? 1.0 : 0.0;
  float a = abs(n - 0.5) * 2.0 * intensity;
  return half4(v * a, v * a, v * a, a);
}
`;

// Cache singleton por processo — RuntimeEffect NUNCA é recompilado durante render (Spec seção 08).
const compiledCache: Record<string, SkRuntimeEffect | null | undefined> = {};

function getOrCompile(key: string, source: string): SkRuntimeEffect | null {
  if (key in compiledCache) return compiledCache[key] ?? null;
  try {
    const effect = Skia?.RuntimeEffect?.Make(source) ?? null;
    compiledCache[key] = effect;
    return effect;
  } catch {
    compiledCache[key] = null;
    return null;
  }
}

export const getPaperGrainEffect = () => getOrCompile('paper-grain', PAPER_GRAIN_SKSL);
export const getHardcoverWeaveEffect = () => getOrCompile('hardcover-weave', HARDCOVER_WEAVE_SKSL);
export const getLeatherEffect = () => getOrCompile('leather-2scale', LEATHER_SKSL);
export const getGrainOverlayEffect = () => getOrCompile('grain-overlay', GRAIN_OVERLAY_SKSL);
