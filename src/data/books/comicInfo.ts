/**
 * ComicInfo.xml: o padrão de metadados de quadrinhos (ComicRack, Komga, Kavita, Mylar, Tachiyomi).
 * Fica na raiz do CBZ e diz título, série, número, roteirista, sinopse, se é mangá (direita para a esquerda)
 * e quais páginas são capa ou página dupla. Puro: texto entra, objeto sai; testado em Node.
 */

export interface ComicPageInfo {
  /** Posição da página (0 = primeira imagem, na ordem do arquivo). */
  image: number;
  type?: string;
  doublePage?: boolean;
}

export interface ComicInfo {
  title?: string;
  series?: string;
  /** Número da edição/capítulo ("12", "12.5"). */
  number?: string;
  volume?: number;
  summary?: string;
  writer?: string;
  artist?: string;
  publisher?: string;
  genre?: string;
  tags: string[];
  language?: string;
  /** Mangá lido da direita para a esquerda (`<Manga>YesAndRightToLeft</Manga>`). */
  rtl?: boolean;
  /** Só a marcação de que é mangá (`<Manga>Yes</Manga>`), sem a direção. */
  manga?: boolean;
  /** Página da capa (a marcada como FrontCover; senão a primeira). */
  coverIndex: number;
  /** Páginas que já são duplas (devem aparecer sozinhas no modo de página dupla). */
  doublePages: number[];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(cp) && cp > 0 && cp < 0x110000 ? String.fromCodePoint(cp) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .trim();

/** Texto de uma tag simples (a primeira), sem diferenciar maiúscula. Vazio vira undefined. */
function tag(xml: string, name: string): string | undefined {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  const v = m ? decode(m[1]) : '';
  return v || undefined;
}

const attr = (el: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(el)?.[1];

/** Pessoas: o ComicInfo separa vários nomes por vírgula. */
const people = (s: string | undefined) => s?.split(/\s*,\s*/).filter(Boolean).join(', ') || undefined;

export function parseComicInfo(xml: string): ComicInfo | null {
  if (!/<ComicInfo[\s>]/i.test(xml)) return null;
  const manga = tag(xml, 'Manga')?.toLowerCase();
  const pages: ComicPageInfo[] = [];
  for (const m of xml.matchAll(/<Page\b[^>]*\/?>/gi)) {
    const image = Number(attr(m[0], 'Image'));
    if (!Number.isInteger(image) || image < 0) continue;
    pages.push({ image, type: attr(m[0], 'Type'), doublePage: /^true$/i.test(attr(m[0], 'DoublePage') ?? '') });
  }
  const volume = Number(tag(xml, 'Volume'));
  const tags = (tag(xml, 'Tags') ?? '')
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const cover = pages.find((p) => /^frontcover$/i.test(p.type ?? ''));
  return {
    title: tag(xml, 'Title'),
    series: tag(xml, 'Series'),
    number: tag(xml, 'Number'),
    volume: Number.isFinite(volume) && volume > 0 ? volume : undefined,
    summary: tag(xml, 'Summary'),
    writer: people(tag(xml, 'Writer')),
    artist: people(tag(xml, 'Penciller')) ?? people(tag(xml, 'Inker')),
    publisher: tag(xml, 'Publisher'),
    genre: tag(xml, 'Genre')?.split(',')[0]?.trim() || undefined,
    tags,
    language: tag(xml, 'LanguageISO'),
    rtl: manga === 'yesandrighttoleft' ? true : undefined,
    manga: manga === 'yes' || manga === 'yesandrighttoleft' ? true : undefined,
    coverIndex: cover?.image ?? 0,
    doublePages: pages.filter((p) => p.doublePage).map((p) => p.image),
  };
}

/**
 * Título para a estante: o do ComicInfo; sem ele, "Série #Número". Edição numerada de uma série sem título
 * próprio vira "Série #12"; com título, "Série #12: Título".
 */
export function comicTitle(info: ComicInfo): string | undefined {
  const issue = info.series && info.number ? `${info.series} #${info.number}` : info.series;
  if (info.title && issue && !info.title.toLowerCase().includes(info.series!.toLowerCase())) return `${issue}: ${info.title}`;
  return info.title ?? issue;
}

/** Posição na série: o número da edição; sem ele, o volume. */
export function comicSeriesIndex(info: ComicInfo): number | undefined {
  const n = Number(info.number?.replace(',', '.'));
  if (Number.isFinite(n) && n >= 0) return n;
  return info.volume;
}
