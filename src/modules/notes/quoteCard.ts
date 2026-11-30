/** Medidas do cartão de citação (a imagem que se compartilha). Puro, para testar sem React Native. */

/** Largura lógica do cartão; a imagem final é gerada em 1080 px de largura a partir dela. */
export const CARD_W = 360;
export const CARD_H = 450;
export const CARD_EXPORT_W = 1080;

const MAX_CHARS = 420;

/** Corta no fim de uma palavra e põe reticências, para o texto nunca estourar o cartão. */
export function clipQuote(text: string, max = MAX_CHARS): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`;
}

/** Quanto mais curta a citação, maior a letra. */
export function quoteFontSize(length: number): number {
  if (length <= 90) return 30;
  if (length <= 180) return 25;
  if (length <= 300) return 21;
  return 18;
}
