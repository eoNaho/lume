import type { Material } from '../types';

export interface MaterialProfile {
  id: Material;
  /** Intensidade inicial do shader (Spec seção 08). */
  intensity: number;
  /** Opacidade do sheen especular de fallback/superfície. */
  sheenOpacity: number;
  /** Contraste da sombra lateral/charneira. */
  shadowStrength: number;
  /** Escala de amostragem relativa ao pixelRatio. */
  textureDensity: number;
}

/** Papel: ruído fino + gradiente suave (0,025–0,045). */
export const paperMaterial: MaterialProfile = {
  id: 'paper',
  intensity: 0.036,
  sheenOpacity: 0.07,
  shadowStrength: 0.22,
  textureDensity: 1.0,
};
