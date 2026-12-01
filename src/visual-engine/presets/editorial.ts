import type { EditorialPalette, Material, Preset } from '../types';

export interface PresetConfig {
  id: Preset;
  name: string;
  bookRotationDeg: number;
  bookMaterial: Material;
  lightIntensity: number;
  lightAngle: number;
  /** Fator de largura do livro relativo à altura do banner. */
  bookHeightRatio: number;
  /** Offset horizontal do livro como fração da largura do banner (0..1). */
  bookCenterXRatio: number;
  /** Offset vertical do centro do livro como fração da altura do banner (0..1). */
  bookCenterYRatio: number;
  /** Se o texto sobre o fundo esquerdo precisa de scrim suave para contraste. */
  textScrimOpacity: number;
}

/** Preset Editorial (`fabric`): ondas de tecido em 3 camadas, luz radial quente e livro inclinado. */
export const fabricPreset: PresetConfig = {
  id: 'fabric',
  name: 'Tecido Editorial',
  bookRotationDeg: 9.0,
  bookMaterial: 'hardcover',
  lightIntensity: 0.92,
  lightAngle: 32,
  bookHeightRatio: 0.68,
  bookCenterXRatio: 0.74,
  bookCenterYRatio: 0.49,
  textScrimOpacity: 0.28,
};

/** Preset Geométrico (`geometric`): círculo tonal luminoso e diagonais limpas. */
export const geometricPreset: PresetConfig = {
  id: 'geometric',
  name: 'Geométrico',
  bookRotationDeg: 8.0,
  bookMaterial: 'hardcover',
  lightIntensity: 0.85,
  lightAngle: 40,
  bookHeightRatio: 0.66,
  bookCenterXRatio: 0.745,
  bookCenterYRatio: 0.50,
  textScrimOpacity: 0.18,
};

export function createEditorialBackdropColors(palette: EditorialPalette) {
  return {
    top: palette.bg,
    bottom: palette.bgSecondary,
    glow: palette.accent,
  };
}
