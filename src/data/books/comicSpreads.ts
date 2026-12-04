/**
 * Página dupla do quadrinho (aparelho deitado): quais páginas aparecem juntas.
 *  - a capa (página 0) fica sozinha: as revistas são montadas para a página 1 cair à direita da 2;
 *  - páginas que já são duplas (imagem larga ou marcadas no ComicInfo) ficam sozinhas;
 *  - o resto vai em pares, na ordem; se a próxima de um par é dupla, a atual fica sozinha.
 * Puro: testado em test/comicSpreads.test.ts.
 */
export function spreadGroups(count: number, singles: ReadonlySet<number>, coverAlone = true): number[][] {
  const groups: number[][] = [];
  let i = 0;
  if (coverAlone && count > 0) {
    groups.push([0]);
    i = 1;
  }
  while (i < count) {
    if (singles.has(i) || i + 1 >= count || singles.has(i + 1)) {
      groups.push([i]);
      i += 1;
    } else {
      groups.push([i, i + 1]);
      i += 2;
    }
  }
  return groups;
}

/** Índice do grupo que contém a página (ou o mais próximo antes dela). */
export function groupOf(groups: readonly number[][], page: number): number {
  for (let g = groups.length - 1; g >= 0; g--) if (groups[g][0] <= page) return g;
  return 0;
}

/** Uma página por vez (aparelho em pé). */
export const singleGroups = (count: number): number[][] => Array.from({ length: count }, (_, i) => [i]);
