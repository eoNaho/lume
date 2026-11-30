/** Trecho selecionado no leitor (EPUB, TXT ou PDF). */

export const SELECT_MAX = 2000;
export const HIGHLIGHT_MIN = 8;

/** Uma palavra só, curta o bastante para o dicionário. */
export function isLookupWord(text: string): boolean {
  return /^\S{1,40}$/.test(text.trim());
}

export function canHighlight(text: string): boolean {
  const n = text.trim().length;
  return n >= HIGHLIGHT_MIN && n <= SELECT_MAX;
}

/** Abre o Tradutor do Google com o trecho, no idioma de destino (edição do dicionário). */
export function translateUrl(text: string, to: 'pt' | 'en' | 'es' | 'fr' = 'pt'): string {
  const q = text.trim().slice(0, 1800);
  return `https://translate.google.com/?sl=auto&tl=${to}&text=${encodeURIComponent(q)}`;
}
