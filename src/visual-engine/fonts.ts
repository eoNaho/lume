import * as Font from 'expo-font';

/**
 * Tipografia editorial do Lume Visual Engine (SIL OFL, 100% offline no bundle).
 * Uma única família serifada clássica de proporção natural (Playfair Display) para títulos
 * editoriais, capas e lombadas — enquanto a interface (botões, subtítulos, metadados)
 * preserva a fonte sans nativa do Lume para total coesão com o restante do aplicativo.
 */
export const FONT_ASSETS = {
  PlayfairRegular: require('../../assets/fonts/PlayfairDisplay-Regular.ttf'),
  PlayfairMedium: require('../../assets/fonts/PlayfairDisplay-Medium.ttf'),
  PlayfairSemiBold: require('../../assets/fonts/PlayfairDisplay-SemiBold.ttf'),
  PlayfairItalic: require('../../assets/fonts/PlayfairDisplay-Italic.ttf'),
  PlayfairMediumItalic: require('../../assets/fonts/PlayfairDisplay-MediumItalic.ttf'),
} as const;

export const FONT_FAMILY = {
  serif: 'PlayfairRegular',
  serifMedium: 'PlayfairMedium',
  serifSemiBold: 'PlayfairSemiBold',
  serifItalic: 'PlayfairItalic',
  serifMediumItalic: 'PlayfairMediumItalic',
  spine: 'PlayfairMedium',
  spineBold: 'PlayfairSemiBold',
  /** Interface usa a fonte sans padrão do sistema (mesma de `src/ui/Text.tsx`). */
  sans: undefined,
  sansMedium: undefined,
  sansSemiBold: undefined,
  sansBold: undefined,
} as const;

let loaded = false;
let loadingPromise: Promise<void> | null = null;

/** Carrega as fontes editoriais uma única vez durante o boot do app. */
export async function loadEditorialFonts(): Promise<void> {
  if (loaded) return;
  if (!loadingPromise) {
    loadingPromise = Font.loadAsync(FONT_ASSETS)
      .then(() => {
        loaded = true;
      })
      .catch((err) => {
        console.warn('[visual-engine] Falha ao carregar fontes editoriais:', err);
        loadingPromise = null;
      });
  }
  return loadingPromise;
}

export function areEditorialFontsLoaded(): boolean {
  return loaded;
}
