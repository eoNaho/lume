/**
 * Fontes usadas exclusivamente pelo Canvas Skia (`useFont`), que exige arquivos TTF locais.
 * Reaproveita a própria `Literata` (OFL, já oficial do Lume em `assets/fonts/Literata-OFL.txt`).
 * Toda a interface React Native usa exclusivamente a tipografia limpa nativa do Lume (`src/ui/Text.tsx`),
 * sem carregar fontes decorativas externas.
 */
export const FONT_ASSETS = {
  LiterataRegular: require('../../assets/fonts/Literata-Regular.ttf'),
  LiterataMedium: require('../../assets/fonts/Literata-Medium.ttf'),
  LiterataItalic: require('../../assets/fonts/Literata-Italic.ttf'),
} as const;

export const FONT_FAMILY = {
  /** Interface React Native usa sempre a fonte nativa do Lume (`undefined`). */
  serif: undefined,
  serifMedium: undefined,
  serifSemiBold: undefined,
  serifItalic: undefined,
  serifMediumItalic: undefined,
  spine: undefined,
  spineBold: undefined,
  sans: undefined,
  sansMedium: undefined,
  sansSemiBold: undefined,
  sansBold: undefined,
} as const;

/** Mantido como no-op compatível com `boot.ts` (não há mais fontes RN customizadas para carregar). */
export async function loadEditorialFonts(): Promise<void> {
  return Promise.resolve();
}

export function areEditorialFontsLoaded(): boolean {
  return true;
}
