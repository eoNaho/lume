import React, { memo, useMemo } from 'react';
import {
  Circle,
  Group,
  Image as SkiaImage,
  Line,
  LinearGradient,
  Path,
  Rect,
  RoundedRect,
  Text as SkiaText,
  rrect,
  rect,
  useFont,
  vec,
} from '@shopify/react-native-skia';
import { FONT_ASSETS } from '../fonts';
import { resolveCoverFit } from '../generators/geometry';
import { hash, resolveGenreStyle } from '../generators/seed';
import { useSkiaCoverImage } from '../generators/useCoverImage';
import { MaterialSurface } from '../materials/MaterialSurface';
import { VISUAL_TOKENS } from '../tokens';
import type { Material, VisualBook } from '../types';

export interface BookCoverNodesProps {
  book: VisualBook;
  x?: number;
  y?: number;
  width: number;
  height: number;
  radius?: number;
  material?: Material;
  /** Renderizador opcional de camada de material sobre o fallback (não pesa sobre letras de capa real). */
  renderFallbackMaterial?: (bounds: { x: number; y: number; width: number; height: number; r: number }) => React.ReactNode;
}

function wrapEditorialTitle(
  title: string,
  maxWidth: number,
  measure: (text: string) => number,
  maxLines = 3,
): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || measure(candidate) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

/**
 * Nós Skia puros da face frontal da capa (para composição dentro de Book3D ou EditorialBanner).
 * - Se `book.coverUrl` existir e carregar: renderiza a capa real da API/arquivo sem inventar arte.
 * - Se não houver capa (ou enquanto carrega): renderiza fallback tipográfico editorial autoral.
 */
export const BookCoverNodes = memo(function BookCoverNodes({
  book,
  x = 0,
  y = 0,
  width,
  height,
  radius = 4,
  material = 'hardcover',
  renderFallbackMaterial,
}: BookCoverNodesProps) {
  const image = useSkiaCoverImage(book.coverUrl, book.coverHeaders);
  const titleSize = Math.max(12, Math.min(22, Math.round(width * 0.145)));
  const authorSize = Math.max(7, Math.min(9.5, Math.round(width * 0.068)));

  const titleFont = useFont(FONT_ASSETS.PlayfairMediumItalic, titleSize);
  const authorFont = useFont(FONT_ASSETS.PlayfairRegular, authorSize);

  const genreStyle = useMemo(() => resolveGenreStyle(book.genres[0] ?? 'ficcao'), [book.genres]);
  const seed = useMemo(() => hash(`v1:cover:${book.id}`), [book.id]);

  // Paleta de fallback respeitando a direção artística (marinho, vinho, grafite, creme)
  const bg = book.fallbackColor ?? (genreStyle.id === 'romance' ? VISUAL_TOKENS.colors.navy : genreStyle.color);
  const isLightBg = bg.toUpperCase() === '#EAE3D7' || bg.toUpperCase() === '#E5DCCB' || bg.toUpperCase() === '#F4F0E6';
  const fg = book.fallbackTextColor ?? (isLightBg ? VISUAL_TOKENS.colors.inkWarm : VISUAL_TOKENS.colors.cream);
  const motifAccent = genreStyle.accentColor ?? VISUAL_TOKENS.colors.accent;
  const motifVariant = genreStyle.id === 'romance' ? 0 : seed % 3;

  const clipRRect = useMemo(() => rrect(rect(x, y, width, height), radius, radius), [x, y, width, height, radius]);

  // Onda editorial / horizonte suave para fallback estilo "Os Dias Azuis"
  const horizonPath = useMemo(() => {
    const midY = y + height * 0.52;
    const peakY = y + height * 0.41;
    const botY = y + height * 0.63;
    return `M ${x} ${midY} C ${x + width * 0.28} ${peakY}, ${x + width * 0.65} ${midY + height * 0.05}, ${x + width} ${midY - height * 0.05} L ${x + width} ${botY} C ${x + width * 0.68} ${botY - height * 0.06}, ${x + width * 0.34} ${botY - height * 0.01}, ${x} ${botY - height * 0.04} Z`;
  }, [x, y, width, height]);

  const horizonShadePath = useMemo(() => {
    const startY = y + height * 0.56;
    const botY = y + height * 0.66;
    return `M ${x} ${startY} C ${x + width * 0.36} ${startY - height * 0.04}, ${x + width * 0.7} ${startY + height * 0.05}, ${x + width} ${startY - height * 0.01} L ${x + width} ${botY} L ${x} ${botY} Z`;
  }, [x, y, width, height]);

  const archPath = useMemo(() => {
    const aw = width * 0.44;
    const ah = height * 0.34;
    const ax = x + width * 0.28;
    const ay = y + height * 0.21;
    const rArch = aw / 2;
    return `M ${ax} ${ay + ah} V ${ay + rArch} A ${rArch} ${rArch} 0 0 1 ${ax + aw} ${ay + rArch} V ${ay + ah} Z`;
  }, [x, y, width, height]);

  const titleLines = useMemo(() => {
    const maxW = width * 0.78;
    const measure = titleFont
      ? (t: string) => titleFont.measureText(t).width
      : (t: string) => t.length * titleSize * 0.56;
    return wrapEditorialTitle(book.title, maxW, measure, 3);
  }, [book.title, width, titleSize, titleFont]);

  const authorText = useMemo(() => book.author.toUpperCase().slice(0, 26), [book.author]);

  const imageFit = useMemo(() => {
    if (!image) return 'cover' as const;
    return resolveCoverFit(image.width(), image.height(), width, height);
  }, [image, width, height]);

  return (
    <Group clip={clipRRect}>
      {/* Fundo da capa (sempre presente como base para loading / contain / fallback) */}
      <RoundedRect x={x} y={y} width={width} height={height} r={radius} color={bg} />

      {image ? (
        <SkiaImage
          image={image}
          x={x}
          y={y}
          width={width}
          height={height}
          fit={imageFit}
        />
      ) : (
        <Group>
          {/* Camada de material procedural no fallback (papel / hardcover / couro / tecido) */}
          {renderFallbackMaterial ? (
            renderFallbackMaterial({ x, y, width, height, r: radius })
          ) : (
            <MaterialSurface
              material={material}
              color={bg}
              seed={seed}
              x={x}
              y={y}
              width={width}
              height={height}
              r={radius}
            />
          )}

          {/* Gradiente atmosférico discreto de papel/tecido */}
          <Rect x={x} y={y} width={width} height={height}>
            <LinearGradient
              start={vec(x, y)}
              end={vec(x + width, y + height)}
              colors={['#FFFFFF14', '#00000000', '#0000003A']}
              positions={[0, 0.48, 1]}
            />
          </Rect>

          {/* Autor no topo */}
          {authorFont && (
            <SkiaText
              x={x + Math.max(10, (width - authorFont.measureText(authorText).width) / 2)}
              y={y + Math.max(16, height * 0.12)}
              font={authorFont}
              text={authorText}
              color={fg}
              opacity={0.78}
            />
          )}

          {/* Composição gráfica editorial (sol + horizonte / arco + lua / faixas) */}
          {motifVariant === 0 && (
            <Group>
              <Circle
                cx={x + width * 0.64}
                cy={y + height * 0.39}
                r={width * 0.22}
                color={VISUAL_TOKENS.colors.accent}
              />
              <Path path={horizonShadePath} color={VISUAL_TOKENS.colors.paperShadow} opacity={0.35} />
              <Path path={horizonPath} color={VISUAL_TOKENS.colors.creamWarm} opacity={0.95} />
            </Group>
          )}
          {motifVariant === 1 && (
            <Group>
              <Circle
                cx={x + width * 0.67}
                cy={y + height * 0.33}
                r={width * 0.19}
                color={motifAccent}
                opacity={0.92}
              />
              <Path path={archPath} color={VISUAL_TOKENS.colors.creamWarm} opacity={0.9} />
            </Group>
          )}
          {motifVariant === 2 && (
            <Group>
              <Rect
                x={x + width * 0.12}
                y={y + height * 0.25}
                width={width * 0.76}
                height={height * 0.26}
                color={motifAccent}
                opacity={0.85}
              />
              <Line
                p1={vec(x + width * 0.12, y + height * 0.56)}
                p2={vec(x + width * 0.88, y + height * 0.56)}
                color={fg}
                strokeWidth={1}
                opacity={0.35}
              />
            </Group>
          )}

          {/* Título editorial em Instrument Serif Italic */}
          {titleFont &&
            titleLines.map((line, i) => {
              const lineH = titleSize * 1.1;
              const startY = y + height - Math.max(14, height * 0.09) - (titleLines.length - 1 - i) * lineH;
              return (
                <SkiaText
                  key={`${i}-${line}`}
                  x={x + width * 0.11}
                  y={startY}
                  font={titleFont}
                  text={line}
                  color={fg}
                />
              );
            })}
        </Group>
      )}
    </Group>
  );
});
