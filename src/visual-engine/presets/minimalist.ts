import type { PresetConfig } from './editorial';

/** Preset Minimalista (`minimal`): pedestal geométrico discreto e fundo fosco. */
export const minimalistPreset: PresetConfig = {
  id: 'minimal',
  name: 'Minimalista',
  bookRotationDeg: 5.0,
  bookMaterial: 'paper',
  lightIntensity: 0.78,
  lightAngle: 45,
  bookHeightRatio: 0.65,
  bookCenterXRatio: 0.74,
  bookCenterYRatio: 0.47,
  textScrimOpacity: 0.12,
};
