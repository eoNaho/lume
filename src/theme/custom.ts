import { create } from 'zustand';
import { docStore } from '@/data/docStore';
import type { ThemePack } from './packs';

export const THEMES_COLLECTION = 'themes';

/** Temas criados pela pessoa. Quem preenche é o módulo `themes`; sem ele a lista fica vazia e só os embutidos valem. */
export const useCustomThemes = create<{ list: ThemePack[] }>(() => ({ list: [] }));

export function startCustomThemes(): () => void {
  const load = () => useCustomThemes.setState({ list: [...docStore.snapshot<ThemePack>(THEMES_COLLECTION)] });
  load();
  return docStore.subscribe(THEMES_COLLECTION, load);
}
