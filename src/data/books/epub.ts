import { ZipFile, type ZipEntry } from './zip';

/**
 * Leitura de EPUB sem DOM: container.xml → OPF → manifesto, espinha (ordem de leitura), capa e sumário.
 * O XML do OPF é regular o bastante para um extrator de tags/atributos, e evita uma biblioteca de XML.
 */

export interface EpubItem {
  id: string;
  href: string; // relativo ao OPF
  path: string; // caminho completo dentro do zip
  type: string;
  properties: string;
}

export interface EpubPackage {
  title: string;
  author: string;
  language: string;
  opfDir: string;
  items: Map<string, EpubItem>;
  /** Capítulos na ordem de leitura. */
  spine: EpubItem[];
  coverPath: string | null;
  tocPath: string | null;
}

export const decodeEntities = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** Atributos de uma tag: `<item id="a" href="b"/>` → { id: 'a', href: 'b' }. */
export function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag))) out[m[1].toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? '');
  return out;
}

/** Todas as tags `<name ...>` (abertura ou autofechada), sem prefixo de namespace. */
export function tags(xml: string, name: string): string[] {
  const re = new RegExp(`<(?:[\\w-]+:)?${name}(\\s[^>]*)?/?>`, 'gi');
  return xml.match(re) ?? [];
}

export function textOf(xml: string, name: string): string {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'i').exec(xml);
  return m ? decodeEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() : '';
}

export function dirname(p: string) {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
}

/** Resolve `../img/a.png` em relação a um arquivo do zip. */
export function resolvePath(fromFile: string, href: string): string {
  const clean = decodeURIComponent(href.split('#')[0].split('?')[0]);
  const parts = (clean.startsWith('/') ? clean.slice(1) : [dirname(fromFile), clean].filter(Boolean).join('/')).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p !== '.' && p !== '') out.push(p);
  }
  return out.join('/');
}

export async function parseEpub(zip: ZipFile): Promise<EpubPackage> {
  const container = await zip.readText('META-INF/container.xml');
  const rootfile = tags(container, 'rootfile').map(attrs).find((a) => a['full-path']);
  if (!rootfile) throw new Error('EPUB inválido: sem arquivo OPF.');
  const opfPath = rootfile['full-path'];
  const opf = await zip.readText(opfPath);

  const manifestXml = /<(?:[\w-]+:)?manifest[\s\S]*?<\/(?:[\w-]+:)?manifest>/i.exec(opf)?.[0] ?? '';
  const items = new Map<string, EpubItem>();
  for (const t of tags(manifestXml, 'item')) {
    const a = attrs(t);
    if (!a.id || !a.href) continue;
    items.set(a.id, { id: a.id, href: a.href, path: resolvePath(opfPath, a.href), type: a['media-type'] ?? '', properties: a.properties ?? '' });
  }

  const spineXml = /<(?:[\w-]+:)?spine[\s\S]*?<\/(?:[\w-]+:)?spine>/i.exec(opf)?.[0] ?? '';
  const spineTag = attrs(tags(spineXml, 'spine')[0] ?? '');
  const spine: EpubItem[] = [];
  for (const t of tags(spineXml, 'itemref')) {
    const a = attrs(t);
    if (a.linear === 'no') continue;
    const it = items.get(a.idref);
    if (it && /x?html/.test(it.type)) spine.push(it);
  }
  if (spine.length === 0) throw new Error('EPUB sem capítulos legíveis.');

  // capa: EPUB3 (properties="cover-image") ou EPUB2 (<meta name="cover" content="id">)
  let cover: EpubItem | undefined = [...items.values()].find((i) => i.properties.split(/\s+/).includes('cover-image'));
  if (!cover) {
    const meta = tags(opf, 'meta').map(attrs).find((a) => a.name === 'cover');
    if (meta?.content) cover = items.get(meta.content);
  }
  if (!cover) cover = [...items.values()].find((i) => /^image\//.test(i.type) && /cover/i.test(i.id + i.href));

  const toc = [...items.values()].find((i) => i.properties.split(/\s+/).includes('nav')) ?? (spineTag.toc ? items.get(spineTag.toc) : undefined);

  const metadata = /<(?:[\w-]+:)?metadata[\s\S]*?<\/(?:[\w-]+:)?metadata>/i.exec(opf)?.[0] ?? opf;
  return {
    title: textOf(metadata, 'title') || 'Sem título',
    author: textOf(metadata, 'creator'),
    language: textOf(metadata, 'language'),
    opfDir: dirname(opfPath),
    items,
    spine,
    coverPath: cover?.path ?? null,
    tocPath: toc?.path ?? null,
  };
}

/** Tamanho descomprimido de cada capítulo, usado como peso para estimar páginas e posição. */
export function spineWeights(zip: ZipFile, pkg: EpubPackage): number[] {
  return pkg.spine.map((it) => Math.max(1, (zip.find(it.path) as ZipEntry | undefined)?.size ?? 1));
}

/** ~1.800 caracteres por página; o XHTML tem marcação, então desconta ~35%. */
export function estimatePages(weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  return Math.max(1, Math.round((total * 0.65) / 1800));
}
