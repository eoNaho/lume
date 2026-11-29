import { create } from 'zustand';
import { docStore, type Doc } from '@/data/docStore';
import { DEFAULT_ACCENT, type ThemeMode } from '@/theme/tokens';
import type { CoverEffect } from '@/theme/fx';

/** Preferências do usuário. Ficam na coleção "settings", então também sincronizam. */
export interface Prefs extends Doc {
  id: 'prefs';
  name: string;
  mode: ThemeMode;
  accent: string;
  readerFont: 'serif' | 'sans' | 'mono';
  readerSize: number;
  readerTheme: number;
  /** Quanto escurecer a leitura por cima do tema, 0 a 0,6. */
  readerDim: number;
  dailyGoalMin: number;
  /** Meta de minutos por semana (últimos 7 dias). */
  weeklyGoalMin: number;
  yearGoalBooks: number;
  /** Libera o botão que busca dados do livro na Open Library. Desligado: nada sai do aparelho. */
  onlineMetadata: boolean;
  /** Desgaste visual das capas e lombadas. */
  coverEffect: CoverEffect;
  /** Id do tema escolhido ('builtin:…' ou 'th_…'). Vazio = usar `mode` e `accent`. */
  themeId: string;
}

export const defaultPrefs: Prefs = {
  id: 'prefs',
  name: 'Leitor',
  mode: 'amoled',
  accent: DEFAULT_ACCENT,
  readerFont: 'serif',
  readerSize: 17,
  readerTheme: 3,
  readerDim: 0,
  dailyGoalMin: 30,
  weeklyGoalMin: 150,
  yearGoalBooks: 30,
  onlineMetadata: false,
  coverEffect: 'vhs',
  themeId: '',
};

interface PrefsStore {
  prefs: Prefs;
  hydrate: () => void;
  set: (patch: Partial<Omit<Prefs, 'id'>>) => void;
}

export const usePrefs = create<PrefsStore>((set, get) => ({
  prefs: defaultPrefs,
  hydrate: () => {
    const saved = docStore.get<Prefs>('settings', 'prefs');
    set({ prefs: { ...defaultPrefs, ...saved } });
    // se outra origem (a nuvem) alterar, reflete na hora
    docStore.subscribe('settings', () => {
      const next = docStore.get<Prefs>('settings', 'prefs');
      if (next) set({ prefs: { ...defaultPrefs, ...next } });
    });
  },
  set: (patch) => {
    const next = { ...get().prefs, ...patch };
    set({ prefs: next });
    void docStore.put('settings', next);
  },
}));
