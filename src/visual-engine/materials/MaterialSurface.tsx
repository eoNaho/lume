import React, { memo, useMemo } from 'react';
import { PixelRatio } from 'react-native';
import {
  LinearGradient,
  RoundedRect,
  Shader,
  vec,
  type Uniforms,
} from '@shopify/react-native-skia';
import { mix } from '@/theme/packs';
import { getFabricDrapeEffect } from '../shaders/fabric';
import {
  getGrainOverlayEffect,
  getHardcoverWeaveEffect,
  getLeatherEffect,
  getPaperGrainEffect,
  hexToRgbNorm,
} from '../shaders/grain';
import type { Material } from '../types';
import { fabricMaterial } from './fabric';
import { hardcoverMaterial } from './hardcover';
import { leatherMaterial } from './leather';
import { paperMaterial, type MaterialProfile } from './paper';

export const MATERIAL_PROFILES: Record<Material, MaterialProfile> = {
  paper: paperMaterial,
  hardcover: hardcoverMaterial,
  leather: leatherMaterial,
  fabric: fabricMaterial,
};

export interface MaterialSurfaceProps {
  material: Material;
  color: string;
  seed: number;
  x: number;
  y: number;
  width: number;
  height: number;
  r?: number;
  /** Sobrescreve a intensidade padrão do material (ex: mais sutil em fundos). */
  intensity?: number;
  /** Quando true, força o modo fallback sem shader (útil para testes/dispositivos legados). */
  forceFallback?: boolean;
}

/**
 * Superfície procedural de material Skia:
 * - Compila cada SkSL uma única vez no módulo (nunca durante render)
 * - Fixa escala ao `PixelRatio.get()` para evitar cintilação durante animações
 * - Faz fallback automático para gradiente tátil caso o RuntimeEffect retorne nulo
 */
export const MaterialSurface = memo(function MaterialSurface({
  material,
  color,
  seed,
  x,
  y,
  width,
  height,
  r = 0,
  intensity,
  forceFallback = false,
}: MaterialSurfaceProps) {
  const profile = MATERIAL_PROFILES[material];
  const effectiveIntensity = intensity ?? profile.intensity;
  const pixelScale = Math.max(1, Math.min(3, PixelRatio.get())) * profile.textureDensity;
  const normalizedSeed = ((seed >>> 0) % 10000) * 0.013;

  const effect = useMemo(() => {
    if (forceFallback) return null;
    switch (material) {
      case 'paper':
        return getPaperGrainEffect();
      case 'hardcover':
        return getHardcoverWeaveEffect();
      case 'leather':
        return getLeatherEffect();
      case 'fabric':
        return getFabricDrapeEffect();
    }
  }, [material, forceFallback]);

  const uniforms = useMemo<Uniforms>(() => {
    const baseColor = hexToRgbNorm(color);
    if (material === 'fabric') {
      const crest = hexToRgbNorm(mix(color, '#F3E9DA', 0.14));
      const valley = hexToRgbNorm(mix(color, '#070606', 0.36));
      const u: Uniforms = {
        baseColor,
        crestColor: crest,
        valleyColor: valley,
        resolution: [Math.max(1, width), Math.max(1, height)],
        intensity: effectiveIntensity,
        seed: normalizedSeed,
        pixelScale,
      };
      return u;
    }
    const u: Uniforms = {
      baseColor,
      intensity: effectiveIntensity,
      seed: normalizedSeed,
      pixelScale,
    };
    return u;
  }, [color, material, width, height, effectiveIntensity, normalizedSeed, pixelScale]);

  if (effect) {
    return (
      <RoundedRect x={x} y={y} width={width} height={height} r={r}>
        <Shader source={effect} uniforms={uniforms} />
      </RoundedRect>
    );
  }

  // Fallback funcional sem shader (Spec seção 08): gradientes sutis coerentes com o material
  const lightTint = mix(color, '#FFFFFF', profile.sheenOpacity);
  const darkTint = mix(color, '#000000', profile.shadowStrength * 0.45);
  return (
    <RoundedRect x={x} y={y} width={width} height={height} r={r} color={color}>
      <LinearGradient
        start={vec(x, y)}
        end={vec(x + width, y + height)}
        colors={[lightTint, color, darkTint]}
        positions={[0, 0.48, 1]}
      />
    </RoundedRect>
  );
});

export interface GrainOverlayProps {
  x: number;
  y: number;
  width: number;
  height: number;
  r?: number;
  seed: number;
  intensity?: number;
}

/**
 * Camada sutil de grain transparente com alpha (para sobrepor em composições de banner/tecido).
 */
export const GrainOverlay = memo(function GrainOverlay({
  x,
  y,
  width,
  height,
  r = 0,
  seed,
  intensity = 0.032,
}: GrainOverlayProps) {
  const effect = useMemo(() => getGrainOverlayEffect(), []);
  const pixelScale = Math.max(1, Math.min(3, PixelRatio.get()));
  const uniforms = useMemo(
    () => ({
      intensity,
      seed: ((seed >>> 0) % 10000) * 0.017,
      pixelScale,
    }),
    [intensity, seed, pixelScale],
  );

  if (!effect) return null;
  return (
    <RoundedRect x={x} y={y} width={width} height={height} r={r}>
      <Shader source={effect} uniforms={uniforms} />
    </RoundedRect>
  );
});
