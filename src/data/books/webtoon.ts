/**
 * Webtoon / manhwa: tiras verticais compridas que se leem rolando, não virando a página.
 * Puro: testado em test/webtoon.test.ts.
 */

/** Uma página é "tira" quando é bem mais alta que larga (página comum de HQ fica perto de 1,5). */
export const STRIP_RATIO = 2.2;

/**
 * O quadrinho parece webtoon? Basta a maioria das páginas medidas (pelo menos 2) serem tiras.
 * `sizes` são as dimensões das primeiras páginas, na ordem.
 */
export function looksLikeWebtoon(sizes: readonly { width: number; height: number }[]): boolean {
  const valid = sizes.filter((s) => s.width > 0 && s.height > 0);
  if (valid.length < 2) return false;
  const strips = valid.filter((s) => s.height / s.width >= STRIP_RATIO).length;
  return strips * 2 > valid.length;
}

export type ComicMode = 'pages' | 'webtoon';

/** O que a pessoa escolheu vence; sem escolha, a detecção decide. */
export const effectiveComicMode = (chosen: ComicMode | undefined, detected: boolean): ComicMode => chosen ?? (detected ? 'webtoon' : 'pages');

/** Altura de uma página na rolagem: largura da tela mantendo a proporção; sem tamanho conhecido, uma estimativa. */
export const stripHeight = (width: number, size: { width: number; height: number } | undefined) =>
  size && size.width > 0 ? Math.round((width * size.height) / size.width) : Math.round(width * 1.5);
