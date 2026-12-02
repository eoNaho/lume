/**
 * Geradores puros de SVG para os 7 widgets Android do Lume (AndroidSVG via SvgWidget).
 * Sem dependência de React Native — 100% testáveis em Node e sem hex fixo em telas.
 */
import { mix, readableOn } from '@/theme/packs';
import type { WidgetTheme } from './model';

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clipText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

function splitTwoLines(text: string, maxPerLine: number): [string, string?] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxPerLine) return [clean];
  const words = clean.split(' ');
  let line1 = '';
  let i = 0;
  while (i < words.length) {
    const next = line1 ? `${line1} ${words[i]}` : words[i];
    if (next.length <= maxPerLine || !line1) {
      line1 = next;
      i++;
    } else break;
  }
  const rest = words.slice(i).join(' ');
  return rest ? [clipText(line1, maxPerLine), clipText(rest, maxPerLine)] : [clipText(line1, maxPerLine)];
}

/**
 * Fundo atmosférico editorial do widget Leitura Atual:
 * gradiente mogno-carmesim quente, brilho radial atrás do livro, ondas aveludadas com
 * reflexo especular na crista e sombra suave projetada atrás da capa.
 */
export function readingWaveBackdropSvg(w: number, h: number, t: WidgetTheme, radius = 26, coverW = 86): string {
  const waveOp1 = t.isLight ? '0.45' : '0.82';
  const waveOp2 = t.isLight ? '0.28' : '0.68';
  const rimOp = t.isLight ? '0.35' : '0.42';
  const shX = Math.round(coverW * 0.22);
  const shW = Math.round(coverW * 1.08);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.bgFrom}"/>
      <stop offset="55%" stop-color="${mix(t.bgFrom, t.bgTo, 0.55)}"/>
      <stop offset="100%" stop-color="${t.bgTo}"/>
    </linearGradient>
    <radialGradient id="bloom" cx="0.22" cy="0.38" r="0.68">
      <stop offset="0%" stop-color="${t.waveBright}" stop-opacity="${t.isLight ? '0.22' : '0.42'}"/>
      <stop offset="65%" stop-color="${t.waveDark}" stop-opacity="${t.isLight ? '0.06' : '0.16'}"/>
      <stop offset="100%" stop-color="${t.bgTo}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="silk1" x1="0.15" y1="0.1" x2="0.95" y2="1">
      <stop offset="0%" stop-color="${t.waveBright}" stop-opacity="${waveOp1}"/>
      <stop offset="55%" stop-color="${t.waveDark}" stop-opacity="${waveOp1}"/>
      <stop offset="100%" stop-color="${t.bgTo}" stop-opacity="0.35"/>
    </linearGradient>
    <linearGradient id="silk2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.waveDark}" stop-opacity="${waveOp2}"/>
      <stop offset="100%" stop-color="${t.bgTo}" stop-opacity="0.25"/>
    </linearGradient>
    <radialGradient id="bookShadow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0%" stop-color="#000000" stop-opacity="${t.isLight ? '0.2' : '0.58'}"/>
      <stop offset="70%" stop-color="#000000" stop-opacity="${t.isLight ? '0.08' : '0.22'}"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" fill="url(#bg)"/>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" fill="url(#bloom)"/>
  <ellipse cx="${shX + Math.round(shW / 2)}" cy="${Math.round(h * 0.56)}" rx="${Math.round(shW * 0.62)}" ry="${Math.round(h * 0.44)}" fill="url(#bookShadow)"/>
  <path d="M ${Math.round(w * 0.42)} ${h} C ${Math.round(w * 0.56)} ${Math.round(h * 0.78)}, ${Math.round(w * 0.68)} ${Math.round(h * 0.84)}, ${Math.round(w * 0.82)} ${Math.round(h * 0.6)} C ${Math.round(w * 0.89)} ${Math.round(h * 0.48)}, ${Math.round(w * 0.94)} ${Math.round(h * 0.36)}, ${w} ${Math.round(h * 0.32)} L ${w} ${h} Z" fill="url(#silk1)"/>
  <path d="M ${Math.round(w * 0.42)} ${h} C ${Math.round(w * 0.56)} ${Math.round(h * 0.78)}, ${Math.round(w * 0.68)} ${Math.round(h * 0.84)}, ${Math.round(w * 0.82)} ${Math.round(h * 0.6)} C ${Math.round(w * 0.89)} ${Math.round(h * 0.48)}, ${Math.round(w * 0.94)} ${Math.round(h * 0.36)}, ${w} ${Math.round(h * 0.32)}" fill="none" stroke="${t.waveRim}" stroke-width="1.3" stroke-opacity="${rimOp}"/>
  <path d="M ${Math.round(w * 0.58)} ${h} C ${Math.round(w * 0.72)} ${Math.round(h * 0.78)}, ${Math.round(w * 0.84)} ${Math.round(h * 0.7)}, ${w} ${Math.round(h * 0.54)} L ${w} ${h} Z" fill="url(#silk2)"/>
  <rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="${radius - 0.5}" fill="none" stroke="${t.border}" stroke-width="1.1" stroke-opacity="0.72"/>
</svg>`;
}

/** Fundo escuro neutro/obsidiana para o widget Meta Diária (contraste calmo como no conceito). */
export function neutralCardBackdropSvg(w: number, h: number, t: WidgetTheme, radius = 26): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="nbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.neutralFrom}"/>
      <stop offset="100%" stop-color="${t.neutralTo}"/>
    </linearGradient>
    <radialGradient id="nglow" cx="0.5" cy="0.34" r="0.65">
      <stop offset="0%" stop-color="${t.accent}" stop-opacity="${t.isLight ? '0.07' : '0.12'}"/>
      <stop offset="100%" stop-color="${t.neutralTo}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" fill="url(#nbg)"/>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" fill="url(#nglow)"/>
  <rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="${radius - 0.5}" fill="none" stroke="${t.border}" stroke-width="1" stroke-opacity="0.6"/>
</svg>`;
}

/** Fundo atmosférico quente para cartões editoriais (Atalho, Fila, Recomendações, Sequência, Mês). */
export function cardBackdropSvg(w: number, h: number, t: WidgetTheme, glowX = 0.24, glowY = 0.34, radius = 24): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.bgFrom}"/>
      <stop offset="100%" stop-color="${t.bgTo}"/>
    </linearGradient>
    <radialGradient id="glow" cx="${glowX}" cy="${glowY}" r="0.76">
      <stop offset="0%" stop-color="${t.waveBright}" stop-opacity="${t.isLight ? '0.2' : '0.38'}"/>
      <stop offset="65%" stop-color="${t.waveDark}" stop-opacity="${t.isLight ? '0.05' : '0.14'}"/>
      <stop offset="100%" stop-color="${t.bgTo}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" fill="url(#bg)"/>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${radius}" fill="url(#glow)"/>
  <rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="${radius - 0.5}" fill="none" stroke="${t.border}" stroke-width="1.1" stroke-opacity="0.72"/>
</svg>`;
}

/** Bloco lateral de páginas 2.5D encostado à direita da capa real. */
export function bookPagesEdgeSvg(height: number, t: WidgetTheme): string {
  const w = 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 0 ${w} ${height}">
  <defs>
    <linearGradient id="pg" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${t.paperShadow}"/>
      <stop offset="28%" stop-color="${t.paperEdge}"/>
      <stop offset="82%" stop-color="${t.paperEdge}"/>
      <stop offset="100%" stop-color="${t.paperShadow}"/>
    </linearGradient>
  </defs>
  <path d="M 0 3 L 7.5 1 L 7.5 ${height - 3} L 0 ${height - 1} Z" fill="url(#pg)"/>
  <line x1="2.4" y1="2.5" x2="2.4" y2="${height - 2}" stroke="${t.paperShadow}" stroke-opacity="0.48" stroke-width="0.65"/>
  <line x1="4.8" y1="2" x2="4.8" y2="${height - 2.5}" stroke="${t.paperShadow}" stroke-opacity="0.42" stroke-width="0.65"/>
  <path d="M 7.5 1 L 9.5 2.5 L 9.5 ${height - 2.5} L 7.5 ${height - 3} Z" fill="${t.bgTo}"/>
</svg>`;
}

/** Capa editorial ilustrada 2.5D em SVG quando o livro não possui imagem de capa (thumb). */
export function proceduralCoverSvg(
  title: string,
  author: string,
  bg: string,
  fg: string,
  accent: string,
  w: number,
  h: number,
): string {
  const [t1, t2] = splitTwoLines(title, 12);
  const safeAuthor = esc(clipText(author, 16).toUpperCase());
  const duneColor = mix(fg, bg, 0.22);
  const skyDeep = mix(bg, '#000000', 0.25);
  const sunCx = Math.round(w * 0.62);
  const sunCy = Math.round(h * 0.37);
  const sunR = Math.round(w * 0.23);
  const fs = Math.max(9, Math.round(w * 0.145));
  const titleMarkup = t2
    ? `<text x="${Math.round(w * 0.52)}" y="${Math.round(h * 0.74)}" text-anchor="middle" font-family="serif" font-style="italic" font-size="${fs}" font-weight="700" fill="${fg}">${esc(t1)}</text>
  <text x="${Math.round(w * 0.52)}" y="${Math.round(h * 0.87)}" text-anchor="middle" font-family="serif" font-style="italic" font-size="${fs}" font-weight="700" fill="${fg}">${esc(t2)}</text>`
    : `<text x="${Math.round(w * 0.52)}" y="${Math.round(h * 0.81)}" text-anchor="middle" font-family="serif" font-style="italic" font-size="${fs}" font-weight="700" fill="${fg}">${esc(t1)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="${skyDeep}"/>
    </linearGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${mix(accent, '#FFFFFF', 0.18)}"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
    <linearGradient id="dune" x1="0" y1="0" x2="1" y2="0.8">
      <stop offset="0%" stop-color="${duneColor}"/>
      <stop offset="100%" stop-color="${mix(duneColor, bg, 0.35)}"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" rx="6" fill="url(#sky)"/>
  <circle cx="${sunCx}" cy="${sunCy}" r="${sunR}" fill="url(#sun)"/>
  <path d="M 0 ${Math.round(h * 0.54)} Q ${Math.round(w * 0.28)} ${Math.round(h * 0.49)} ${Math.round(w * 0.56)} ${Math.round(h * 0.45)} Q ${Math.round(w * 0.8)} ${Math.round(h * 0.41)} ${w} ${Math.round(h * 0.46)} L ${w} ${Math.round(h * 0.66)} Q ${Math.round(w * 0.55)} ${Math.round(h * 0.55)} 0 ${Math.round(h * 0.64)} Z" fill="url(#dune)"/>
  <path d="M 0 ${Math.round(h * 0.62)} Q ${Math.round(w * 0.48)} ${Math.round(h * 0.53)} ${w} ${Math.round(h * 0.63)} L ${w} ${h} L 0 ${h} Z" fill="${skyDeep}"/>
  <rect x="0" y="0" width="5" height="${h}" rx="2" fill="#000000" opacity="0.28"/>
  <rect x="5" y="0" width="1.2" height="${h}" fill="#FFFFFF" opacity="0.18"/>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="5.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.15" stroke-width="0.8"/>
  <text x="${Math.round(w * 0.52)}" y="${Math.round(h * 0.14)}" text-anchor="middle" font-size="${Math.max(5.8, Math.round(w * 0.082))}" font-weight="600" letter-spacing="0.6" fill="${fg}" opacity="0.84">${safeAuthor}</text>
  ${titleMarkup}
</svg>`;
}

/**
 * Capa atmosférica inclinada para o widget Recomendações (4×2), quando a sugestão não traz imagem.
 * Inspirada em "Além do Vale": pôr do sol quente sobre cordilheiras em camadas + inclinação 2.5D.
 */
export function recommendScenicCoverSvg(w: number, h: number, t: WidgetTheme): string {
  const skyTop = mix(t.surface, t.text, t.isLight ? 0.14 : 0.24);
  const sunset = mix(t.accent, t.paperEdge, 0.42);
  const ridge1 = mix(t.bgTo, t.accent, 0.22);
  const ridge2 = mix(t.bgTo, t.surface, 0.45);
  const ridge3 = mix(t.bgTo, '#000000', t.isLight ? 0.1 : 0.35);
  const bookW = w - 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="rsky" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="${skyTop}"/>
      <stop offset="38%" stop-color="${sunset}"/>
      <stop offset="62%" stop-color="${t.accent}"/>
      <stop offset="100%" stop-color="${ridge3}"/>
    </linearGradient>
    <linearGradient id="rpages" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${t.paperShadow}"/>
      <stop offset="40%" stop-color="${t.paperEdge}"/>
      <stop offset="100%" stop-color="${t.paperShadow}"/>
    </linearGradient>
  </defs>
  <path d="M ${bookW - 1} 4 L ${w - 2} 2 L ${w - 2} ${h - 2} L ${bookW - 1} ${h} Z" fill="url(#rpages)"/>
  <rect x="0" y="2" width="${bookW}" height="${h - 2}" rx="6" fill="url(#rsky)"/>
  <path d="M 0 ${Math.round(h * 0.48)} L ${Math.round(bookW * 0.26)} ${Math.round(h * 0.38)} L ${Math.round(bookW * 0.56)} ${Math.round(h * 0.49)} L ${Math.round(bookW * 0.82)} ${Math.round(h * 0.34)} L ${bookW} ${Math.round(h * 0.44)} L ${bookW} ${h} L 0 ${h} Z" fill="${ridge1}" opacity="0.88"/>
  <path d="M 0 ${Math.round(h * 0.6)} L ${Math.round(bookW * 0.34)} ${Math.round(h * 0.48)} L ${Math.round(bookW * 0.68)} ${Math.round(h * 0.62)} L ${bookW} ${Math.round(h * 0.52)} L ${bookW} ${h} L 0 ${h} Z" fill="${ridge2}" opacity="0.94"/>
  <path d="M 0 ${Math.round(h * 0.72)} L ${Math.round(bookW * 0.44)} ${Math.round(h * 0.64)} L ${Math.round(bookW * 0.78)} ${Math.round(h * 0.74)} L ${bookW} ${Math.round(h * 0.68)} L ${bookW} ${h} L 0 ${h} Z" fill="${ridge3}"/>
  <rect x="0" y="2" width="5" height="${h - 2}" rx="2" fill="#000000" opacity="0.28"/>
  <rect x="5" y="2" width="1.2" height="${h - 2}" fill="#FFFFFF" opacity="0.22"/>
  <rect x="0.5" y="2.5" width="${bookW - 1}" height="${h - 3}" rx="5.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="0.8"/>
</svg>`;
}

/** Anel circular de progresso da meta diária com brilho suave e livro aberto ao centro (Widget 2×2). */
export function goalRingSvg(ratio: number, size: number, t: WidgetTheme): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  const stroke = Math.max(8, Math.round(size * 0.125));
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - stroke) / 2 - 3;
  const circ = 2 * Math.PI * r;
  const dash = clamped > 0 ? Math.max(circ * 0.05, circ * clamped) : 0;
  const gap = Math.max(0, circ - dash);
  const bW = Math.round(size * 0.27);
  const bH = Math.round(size * 0.19);
  const bx = cx - bW / 2;
  const by = cy - bH / 2;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.accentBright}"/>
      <stop offset="100%" stop-color="${t.accent}"/>
    </linearGradient>
  </defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${t.track}" stroke-width="${stroke}" stroke-opacity="0.85"/>
  ${dash > 0 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${t.accent}" stroke-width="${stroke + 4}" stroke-opacity="0.18" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>` : ''}
  ${dash > 0 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#ringGrad)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>` : ''}
  <path d="M ${cx} ${by + 3} C ${cx - 4} ${by}, ${bx + 3} ${by}, ${bx} ${by + 2} L ${bx} ${by + bH} C ${bx + 4} ${by + bH - 2}, ${cx - 4} ${by + bH - 1}, ${cx} ${by + bH + 1} C ${cx + 4} ${by + bH - 1}, ${bx + bW - 4} ${by + bH - 2}, ${bx + bW} ${by + bH} L ${bx + bW} ${by + 2} C ${bx + bW - 3} ${by}, ${cx + 4} ${by}, ${cx} ${by + 3} Z" fill="none" stroke="${t.text}" stroke-width="2" stroke-linejoin="round"/>
  <line x1="${cx}" y1="${by + 3}" x2="${cx}" y2="${by + bH + 1}" stroke="${t.text}" stroke-width="1.8"/>
</svg>`;
}

/** Emblema Lume esculpido em 3D (livro aberto em carmesim com dobra sombreada). */
export function lumeMarkSvg(size: number, t: WidgetTheme): string {
  const h = Math.round(size * 0.72);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${h}" viewBox="0 0 68 48">
  <defs>
    <radialGradient id="aura" cx="0.5" cy="0.55" r="0.55">
      <stop offset="0%" stop-color="${t.accent}" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="${t.accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="wingL" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.accentBright}"/>
      <stop offset="55%" stop-color="${t.accent}"/>
      <stop offset="100%" stop-color="${t.accentDeep}"/>
    </linearGradient>
    <linearGradient id="wingR" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${t.accent}"/>
      <stop offset="100%" stop-color="${t.accentDeep}"/>
    </linearGradient>
  </defs>
  <ellipse cx="34" cy="28" rx="30" ry="18" fill="url(#aura)"/>
  <path d="M 33 38 C 25 30 15 28 7 30 L 7 7 C 17 8 27 13 33 23 Z" fill="url(#wingL)"/>
  <path d="M 35 38 C 43 31 53 29 61 31 L 61 13 C 51 13 42 18 35 27 Z" fill="url(#wingR)"/>
  <path d="M 9 34 C 20 32 28 35 34 42 C 40 35 48 32 59 34" fill="none" stroke="${t.paperEdge}" stroke-opacity="0.45" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;
}

export interface QueueShelfBook {
  title: string;
  bg: string;
}

/**
 * Estante unificada 2.5D de livros para o widget Próximas Leituras:
 * livros colados na base, alturas variadas, sombreamento direcional,
 * lombada curva, bloco de páginas e sombra projetada entre livros vizinhos.
 */
export function queueShelfSvg(books: readonly QueueShelfBook[], w: number, h: number, t: WidgetTheme): string {
  const count = Math.max(1, books.length);
  const gap = 4;
  const weights = books.map((_, i) => (i === 2 ? 0.84 : i === 3 ? 1.24 : 1));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const availW = w - gap * (count - 1);
  const heightScales = [0.84, 0.91, 0.96, 1, 0.88];

  let cursorX = 0;
  const defs: string[] = [];
  const shapes: string[] = [];

  books.forEach((book, idx) => {
    const bw = Math.max(36, Math.round((availW * weights[idx]) / totalWeight));
    const bh = Math.round(h * (heightScales[idx % heightScales.length] ?? 0.92));
    const y = h - bh;
    const faceW = Math.max(28, bw - 6);
    const x = cursorX;
    const fg = readableOn(book.bg);
    const lightTone = mix(book.bg, '#FFFFFF', 0.14);
    const darkTone = mix(book.bg, '#000000', 0.24);
    const vertical = idx === 2;
    const cx = Math.round(x + faceW / 2);

    defs.push(`<linearGradient id="qb${idx}" x1="0" y1="0" x2="1" y2="0.25">
      <stop offset="0%" stop-color="${lightTone}"/>
      <stop offset="68%" stop-color="${book.bg}"/>
      <stop offset="100%" stop-color="${darkTone}"/>
    </linearGradient>`);

    let labelSvg = '';
    const fontSize = Math.max(8.5, Math.min(11.5, Math.round(faceW * 0.185)));
    if (vertical) {
      const safe = esc(clipText(book.title, 10));
      const cy = Math.round(y + bh * 0.54);
      labelSvg = `<text x="${cx + 3}" y="${cy}" text-anchor="middle" font-family="serif" font-size="${fontSize}" font-weight="600" fill="${fg}" transform="rotate(-90 ${cx} ${cy})">${safe}</text>`;
    } else {
      const [l1, l2] = splitTwoLines(book.title, faceW >= 60 ? 10 : 8);
      labelSvg = l2
        ? `<text x="${cx}" y="${Math.round(y + bh * 0.52)}" text-anchor="middle" font-family="serif" font-size="${Math.max(8.5, fontSize - 0.8)}" font-weight="600" fill="${fg}">${esc(l1)}</text>
  <text x="${cx}" y="${Math.round(y + bh * 0.72)}" text-anchor="middle" font-family="serif" font-size="${Math.max(8.5, fontSize - 0.8)}" font-weight="600" fill="${fg}">${esc(l2)}</text>`
        : `<text x="${cx}" y="${Math.round(y + bh * 0.64)}" text-anchor="middle" font-family="serif" font-size="${fontSize}" font-weight="600" fill="${fg}">${esc(l1)}</text>`;
    }

    // Sombra suave à esquerda lançada pelo livro anterior + bloco de páginas à direita
    shapes.push(`<g>
      <path d="M ${x + faceW - 1} ${y + 3} L ${x + bw} ${y + 5} L ${x + bw} ${h} L ${x + faceW - 1} ${h} Z" fill="${t.paperEdge}" opacity="0.88"/>
      <line x1="${x + faceW + 2}" y1="${y + 4}" x2="${x + faceW + 2}" y2="${h}" stroke="${t.paperShadow}" stroke-opacity="0.45" stroke-width="0.6"/>
      <rect x="${x}" y="${y}" width="${faceW}" height="${bh + 4}" rx="5" fill="url(#qb${idx})"/>
      <rect x="${x}" y="${y}" width="3.5" height="${bh + 4}" rx="2" fill="#000000" opacity="0.22"/>
      <rect x="${x + 3.5}" y="${y + 1}" width="1" height="${bh}" fill="#FFFFFF" opacity="0.18"/>
      <rect x="${x + 0.5}" y="${y + 0.5}" width="${faceW - 1}" height="${bh + 3}" rx="4.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="0.7"/>
      ${labelSvg}
    </g>`);

    cursorX += bw + gap;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>${defs.join('')}</defs>
  ${shapes.join('')}
</svg>`;
}

/** Compatibilidade com testes legados: renderiza 1 livro na estante. */
export function queueBookSvg(
  title: string,
  bg: string,
  _fg: string,
  w: number,
  h: number,
  _vertical: boolean,
  t: WidgetTheme,
): string {
  return queueShelfSvg([{ title, bg }], w, h, t);
}

/**
 * Barras verticais brilhantes com degradê suave até a base (como no conceito de Leituras do Mês).
 * Adapta automaticamente a quantidade (5 ou 7 barras) e altura.
 */
export function monthBarsSvg(bars: readonly number[], w: number, h: number, t: WidgetTheme): string {
  const count = Math.max(1, bars.length);
  const gap = count > 5 ? 4 : 5;
  const barW = Math.max(5, Math.min(11, Math.floor((w - gap * (count - 1)) / count)));
  const totalW = count * barW + (count - 1) * gap;
  const offsetX = Math.max(0, w - totalW);

  const rects = bars
    .map((ratio, idx) => {
      const clamped = Math.max(0.2, Math.min(1, ratio));
      const bh = Math.max(10, Math.round((h - 4) * clamped));
      const x = offsetX + idx * (barW + gap);
      const y = h - bh;
      const r = Math.max(2.5, Math.round(barW / 2));
      const opacity = (0.36 + (idx / Math.max(1, count - 1)) * 0.64).toFixed(2);
      const glow =
        clamped >= 0.65
          ? `<rect x="${x - 2}" y="${y - 2}" width="${barW + 4}" height="${bh + 2}" rx="${r + 2}" fill="${t.accent}" opacity="0.16"/>`
          : '';
      return `${glow}<rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="${r}" fill="url(#barGrad)" opacity="${opacity}"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${t.accentBright}" stop-opacity="1"/>
      <stop offset="55%" stop-color="${t.accent}" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="${t.waveDark}" stop-opacity="0.16"/>
    </linearGradient>
  </defs>
  ${rects}
</svg>`;
}

/** Ícones vetoriais compactos para os widgets. */
export function flameIconSvg(color: string, size = 22): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">
  <defs>
    <radialGradient id="fglow" cx="0.5" cy="0.58" r="0.5">
      <stop offset="0%" stop-color="${color}" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="12" cy="13" r="10.5" fill="url(#fglow)"/>
  <path d="M12.3 2C11.9 5.5 9.6 7.3 8 9.2C6.4 11 5.5 12.8 5.5 14.9C5.5 18.6 8.4 21.5 12 21.5C15.6 21.5 18.5 18.6 18.5 14.9C18.5 11.4 16.4 8.2 14.6 6.2C14.7 7.8 14 9 13.1 9.6C13.6 7.1 13.4 4.2 12.3 2Z" fill="${color}"/>
  <path d="M12 19.2C10.5 19.2 9.4 18 9.4 16.5C9.4 15.1 10.4 14 11.7 13C12.7 14 14.6 15.2 14.6 16.7C14.6 18.1 13.4 19.2 12 19.2Z" fill="#FFFFFF" opacity="0.32"/>
</svg>`;
}

export function miniChartIconSvg(color: string, size = 18): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">
  <rect x="4" y="13" width="4" height="7" rx="1.5" fill="${color}" opacity="0.58"/>
  <rect x="10" y="9" width="4" height="11" rx="1.5" fill="${color}" opacity="0.82"/>
  <rect x="16" y="4" width="4" height="16" rx="1.5" fill="${color}"/>
</svg>`;
}

export function bookmarkIconSvg(color: string, size = 18): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">
  <path d="M6 4.5C6 3.7 6.7 3 7.5 3H16.5C17.3 3 18 3.7 18 4.5V20.5L12 16.5L6 20.5V4.5Z" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>
</svg>`;
}

export function playIconSvg(color: string, size = 15): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">
  <path d="M8.5 5.2L19.5 12L8.5 18.8V5.2Z" fill="${color}"/>
</svg>`;
}

export function arrowRightIconSvg(color: string, size = 16): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">
  <path d="M5 12H19M13 6L19 12L13 18" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

export function checkIconSvg(color: string, size = 11): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">
  <path d="M5 12.5L10 17.5L19 7.5" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

/** Barra de progresso linear com brilho suave no preenchimento (Widget Leitura Atual). */
export function progressBarSvg(percent: number, w: number, h: number, t: WidgetTheme): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = Math.round(h / 2);
  const fillW = clamped > 0 ? Math.max(h, Math.round((w * clamped) / 100)) : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="pfill" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${t.accent}"/>
      <stop offset="100%" stop-color="${t.accentBright}"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${w}" height="${h}" rx="${r}" fill="${t.track}" fill-opacity="0.88"/>
  ${fillW > 0 ? `<rect x="0" y="0" width="${fillW}" height="${h}" rx="${r}" fill="url(#pfill)"/>` : ''}
</svg>`;
}
