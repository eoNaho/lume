/**
 * Geometria 2.5D pura para livros físicos (Spec v1.0, seção 06).
 * Sem dependência de React Native — 100% testável em Node.
 */

export interface Book25DGeometry {
  width: number;
  height: number;
  depth: number;
  /** Deslocamento horizontal e vertical da projeção oblíqua (dx = d, dy = -d/3). */
  dx: number;
  dy: number;
  /** Path SVG/Skia da capa frontal. */
  frontPath: string;
  /** Path SVG/Skia do bloco lateral de páginas (direita). */
  pagesPath: string;
  /** Path SVG/Skia da borda superior das páginas (topo). */
  topPagesPath: string;
  /** Path SVG/Skia da contracapa deslocada atrás das páginas. */
  backPath: string;
  /** Coordenadas das linhas finas das folhas ao longo do bloco lateral. */
  pageLines: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  /** Posição x da charneira (hinge) na capa frontal. */
  hingeX: number;
  /** Caixa envolvente local (antes da rotação). */
  bounds: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
}

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

/**
 * Constrói as quatro superfícies no mesmo sistema de coordenadas:
 * contracapa, bloco de páginas (lateral + topo), capa frontal e charneira.
 */
export function bookGeometry(w: number, h: number, d: number): Book25DGeometry {
  const safeW = Math.max(24, w);
  const safeH = Math.max(36, h);
  const safeD = Math.min(22, Math.max(4, d));

  const dx = safeD;
  const dy = -safeD / 3;
  // Contracapa se projeta ligeiramente além do bloco de páginas (espessura do papelão da capa dura)
  const boardOverhang = Math.max(1.5, Math.min(3, safeD * 0.18));
  const pageInset = Math.max(1.5, Math.min(3, safeH * 0.015));

  const frontPath = `M 0 0 H ${safeW} V ${safeH} H 0 Z`;

  // Bloco de páginas recuado ligeiramente no topo e na base para deixar a capa dura sobressair
  const pagesPath = [
    `M ${safeW} ${pageInset}`,
    `L ${safeW + dx - 1} ${dy + pageInset}`,
    `L ${safeW + dx - 1} ${safeH + dy - pageInset}`,
    `L ${safeW} ${safeH - pageInset}`,
    'Z',
  ].join(' ');

  // Topo visível das páginas entre a capa frontal e a contracapa
  const topPagesPath = [
    `M ${pageInset} 0`,
    `L ${dx + pageInset} ${dy}`,
    `L ${safeW + dx - 1} ${dy}`,
    `L ${safeW} 0`,
    'Z',
  ].join(' ');

  // Contracapa escura deslocada atrás do bloco de páginas
  const backPath = [
    `M ${dx + boardOverhang * 0.4} ${dy - boardOverhang * 0.4}`,
    `H ${safeW + dx + boardOverhang}`,
    `V ${safeH + dy + boardOverhang * 0.6}`,
    `H ${dx + boardOverhang * 0.4}`,
    'Z',
  ].join(' ');

  // Linhas sutis das folhas dentro do bloco de páginas
  const lineCount = Math.max(3, Math.min(8, Math.round(safeD / 2.2)));
  const pageLines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (let i = 1; i < lineCount; i++) {
    const t = i / lineCount;
    const lx = safeW + (dx - 1) * t;
    const yTop = pageInset + dy * t;
    const yBottom = safeH - pageInset + dy * t;
    pageLines.push({ x1: lx, y1: yTop, x2: lx, y2: yBottom });
  }

  const hingeX = Math.max(5, Math.round(safeW * 0.068));

  const minX = 0;
  const minY = dy - boardOverhang;
  const maxX = safeW + dx + boardOverhang;
  const maxY = safeH + boardOverhang;

  return {
    width: safeW,
    height: safeH,
    depth: safeD,
    dx,
    dy,
    frontPath,
    pagesPath,
    topPagesPath,
    backPath,
    pageLines,
    hingeX,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
  };
}

/**
 * Decide entre `cover` e `contain` conforme a proporção original da capa real,
 * evitando cortar títulos essenciais quando a capa diverge da proporção do livro (Spec seção 06).
 */
export function resolveCoverFit(
  imageWidth: number,
  imageHeight: number,
  targetWidth: number,
  targetHeight: number,
): 'cover' | 'contain' {
  if (imageWidth <= 0 || imageHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return 'cover';
  }
  const imgAspect = imageWidth / imageHeight;
  const targetAspect = targetWidth / targetHeight;
  const ratio = imgAspect / targetAspect;
  // Se a proporção estiver dentro de ~30% da proporção editorial alvo, preenche em cover; senão preserva com contain
  return ratio >= 0.72 && ratio <= 1.38 ? 'cover' : 'contain';
}
