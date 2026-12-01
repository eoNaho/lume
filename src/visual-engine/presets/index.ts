import { archPreset } from './classic';
import { fabricPreset, geometricPreset, type PresetConfig } from './editorial';
import { minimalistPreset } from './minimalist';
import type { Preset } from '../types';

export const PRESET_REGISTRY: Record<Preset, PresetConfig> = {
  fabric: fabricPreset,
  geometric: geometricPreset,
  arch: archPreset,
  minimal: minimalistPreset,
};

export const ALL_PRESETS: readonly Preset[] = ['fabric', 'geometric', 'arch', 'minimal'] as const;

export function getPresetConfig(preset: Preset): PresetConfig {
  return PRESET_REGISTRY[preset] ?? fabricPreset;
}
