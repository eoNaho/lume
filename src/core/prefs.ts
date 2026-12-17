import { create } from 'zustand';
import { docStore, type Doc } from '@/data/docStore';
import { DEFAULT_ACCENT, type ThemeMode } from '@/theme/tokens';
import type { CoverEffect } from '@/theme/fx';
import { DEFAULT_AUTO_COLLECTION_RULES, normalizeAutoCollectionRules, type AutoCollectionRules } from '@/domain/autoCollections';
import type { HighlightColor } from '@/domain/types';
import type { ReaderFont } from './module';
import type { LocalePref } from './i18n/core';

/** Preferências do usuário. Ficam na coleção "settings", então também sincronizam. */
export interface Prefs extends Doc {
  id: 'prefs';
  name: string;
  /** Idioma dos textos do app. `system` segue o aparelho. */
  locale: LocalePref;
  mode: ThemeMode;
  accent: string;
  readerFont: ReaderFont;
  readerSize: number;
  readerLineSpacing: number;
  readerJustify: boolean;
  readerHyphenate: boolean;
  /** Margem horizontal do EPUB/TXT, 12 a 48. */
  readerMargin: number;
  /** Zoom do PDF, 0,8 a 2,5. */
  readerPdfZoom: number;
  readerPaged: boolean;
  /** Anima a virada de página no modo paginado (do aparelho, não por livro). */
  readerAnimate: boolean;
  /** Zonas de toque que viram a página no EPUB e no TXT. */
  readerTapZones: 'default' | 'wide' | 'swapped';
  readerColumns: 1 | 2;
  readerIndent: number;
  readerParagraphGap: number;
  readerWeight: 400 | 700;
  readerPdfScroll: boolean;
  readerPdfCrop: boolean;
  readerOrientation: 'default' | 'portrait' | 'landscape';
  readerVolumeKeys: boolean;
  readerTheme: number;
  /** Quanto escurecer a leitura por cima do tema, 0 a 0,6. */
  readerDim: number;
  highlightColor?: HighlightColor;
  dailyGoalMin: number;
  /** Meta de minutos por semana (últimos 7 dias). */
  weeklyGoalMin: number;
  yearGoalBooks: number;
  /** Libera o botão que busca dados do livro na Open Library. Desligado: nada sai do aparelho. */
  onlineMetadata: boolean;
  /** Libera a consulta de palavras no Wiktionary (a palavra sai do aparelho). Desligado: só o dicionário offline. */
  dictionaryOnline: boolean;
  /** Edição do Wiktionary usada na consulta: o idioma das definições. */
  dictionaryEdition: 'pt' | 'en' | 'es' | 'fr';
  /** Velocidade da leitura em voz alta (1 = normal). */
  ttsRate: number;
  /** Idioma da voz (BCP 47). */
  ttsLanguage: string;
  /** Desgaste visual das capas e lombadas. */
  coverEffect: CoverEffect;
  /** Id do tema escolhido ('builtin:…' ou 'th_…'). Vazio = usar `mode` e `accent`. */
  themeId: string;
  /** Nas fontes, esconde obras sem arquivo público para baixar. */
  hideUndownloadable: boolean;
  /** Quais eixos viram coleção automática na tela Coleções. */
  autoCollections: AutoCollectionRules;
  /** Ordem dos blocos do Início (ids de `home.body` e `want`). Vazio = padrão. */
  homeOrder: string[];
  /** Blocos do Início que a pessoa escondeu. */
  homeHidden: string[];
}

export const defaultPrefs: Prefs = {
  id: 'prefs',
  name: 'Leitor',
  locale: 'system',
  mode: 'amoled',
  accent: DEFAULT_ACCENT,
  readerFont: 'sans',
  readerSize: 17,
  readerLineSpacing: 1.62,
  readerJustify: false,
  readerHyphenate: false,
  readerMargin: 24,
  readerPdfZoom: 1,
  readerPaged: false,
  readerAnimate: false,
  readerTapZones: 'default',
  readerColumns: 1,
  readerIndent: 0,
  readerParagraphGap: 0.9,
  readerWeight: 400,
  readerPdfScroll: false,
  readerPdfCrop: false,
  readerOrientation: 'default',
  readerVolumeKeys: true,
  readerTheme: 3,
  readerDim: 0,
  dailyGoalMin: 30,
  weeklyGoalMin: 150,
  yearGoalBooks: 30,
  onlineMetadata: false,
  dictionaryOnline: false,
  dictionaryEdition: 'pt',
  ttsRate: 1,
  ttsLanguage: 'pt-BR',
  coverEffect: 'vhs',
  themeId: '',
  hideUndownloadable: false,
  autoCollections: DEFAULT_AUTO_COLLECTION_RULES,
  homeOrder: [],
  homeHidden: [],
};

function mergePrefs(saved?: Partial<Prefs> | null): Prefs {
  return {
    ...defaultPrefs,
    ...saved,
    id: 'prefs',
    autoCollections: normalizeAutoCollectionRules(saved?.autoCollections),
    homeOrder: Array.isArray(saved?.homeOrder) ? saved.homeOrder.filter((id) => typeof id === 'string') : [],
    homeHidden: Array.isArray(saved?.homeHidden) ? saved.homeHidden.filter((id) => typeof id === 'string') : [],
  };
}

interface PrefsStore {
  prefs: Prefs;
  hydrate: () => void;
  set: (patch: Partial<Omit<Prefs, 'id'>>) => void;
}

export const usePrefs = create<PrefsStore>((set, get) => ({
  prefs: defaultPrefs,
  hydrate: () => {
    const saved = docStore.get<Prefs>('settings', 'prefs');
    set({ prefs: mergePrefs(saved) });
    // se outra origem (a nuvem) alterar, reflete na hora
    docStore.subscribe('settings', () => {
      const next = docStore.get<Prefs>('settings', 'prefs');
      if (next) set({ prefs: mergePrefs(next) });
    });
  },
  set: (patch) => {
    const next = mergePrefs({ ...get().prefs, ...patch });
    set({ prefs: next });
    void docStore.put('settings', next);
  },
}));
