import { Skia, type SkRuntimeEffect } from '@shopify/react-native-skia';

/**
 * Shader de Tecido Editorial (Spec v1.0, seções 07 e 08):
 * Combina luminância de ondas/dobras orgânicas (cristas iluminadas e vales escuros)
 * com micro-fibras direcionais e grão sutil — não confunde noise com volume.
 */
const FABRIC_DRAPE_SKSL = `
uniform float3 baseColor;
uniform float3 crestColor;
uniform float3 valleyColor;
uniform float2 resolution;
uniform float intensity;
uniform float seed;
uniform float pixelScale;

float hash21(float2 p) {
  return fract(sin(dot(p, float2(12.9898, 78.233)) + seed) * 43758.5453);
}

half4 main(float2 xy) {
  float2 uv = xy / max(resolution, float2(1.0, 1.0));
  // Dobras diagonais suaves de veludo/seda fosca com fase determinística
  float phase = fract(seed * 0.0137) * 6.28318;
  float foldA = sin((uv.x * 4.2 + uv.y * 2.6) + phase);
  float foldB = sin((uv.x * 8.1 - uv.y * 3.4) * 0.7 + phase * 1.4);
  float wave = clamp(0.5 + 0.34 * foldA + 0.16 * foldB, 0.0, 1.0);

  // Combina vale escuro -> base -> crista iluminada
  float3 tone = wave < 0.5
    ? mix(valleyColor, baseColor, wave * 2.0)
    : mix(baseColor, crestColor, (wave - 0.5) * 2.0);

  // Micro-fibras diagonais + grain discreto fixado ao pixelScale
  float2 p = xy * pixelScale;
  float fiber = sin((p.x * 0.9 + p.y * 0.45)) * 0.5;
  float grain = (hash21(floor(p)) - 0.5);
  float tex = (fiber * 0.45 + grain * 0.55) * intensity;

  return half4(clamp(tone + tex, 0.0, 1.0), 1.0);
}
`;

let fabricEffect: SkRuntimeEffect | null | undefined;

export function getFabricDrapeEffect(): SkRuntimeEffect | null {
  if (fabricEffect !== undefined) return fabricEffect;
  try {
    fabricEffect = Skia?.RuntimeEffect?.Make(FABRIC_DRAPE_SKSL) ?? null;
  } catch {
    fabricEffect = null;
  }
  return fabricEffect;
}
