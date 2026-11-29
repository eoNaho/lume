import { attrs, resolvePath, tags, textOf, type EpubPackage } from './epub';
import type { ZipFile } from './zip';

/** Uma linha do sumário: o texto, o nível de recuo e o capítulo (posição na espinha) para onde leva. */
export interface TocEntry {
  label: string;
  depth: number;
  /** Índice do capítulo em `pkg.spine`. */
  target: number;
}

const clean = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

interface Raw {
  label: string;
  href: string;
  depth: number;
}

/** EPUB 3: `<nav epub:type="toc"><ol><li><a href>…</a><ol>…</ol></li></ol></nav>`. */
function rawFromNav(xml: string): Raw[] {
  const navs = xml.match(/<nav\b[\s\S]*?<\/nav>/gi) ?? [];
  const nav = navs.find((n) => /epub:type\s*=\s*["'][^"']*\btoc\b/i.test(n)) ?? navs[0];
  if (!nav) return [];
  const out: Raw[] = [];
  let depth = -1;
  for (const m of nav.matchAll(/<ol\b[^>]*>|<\/ol>|<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    if (/^<ol/i.test(m[0])) depth++;
    else if (/^<\/ol/i.test(m[0])) depth--;
    else {
      const href = attrs(`<a ${m[1] ?? ''}>`).href;
      const label = clean(m[2]);
      if (href && label) out.push({ label, href, depth: Math.max(0, depth) });
    }
  }
  return out;
}

/** EPUB 2: `toc.ncx` com `<navPoint>` aninhados. */
function rawFromNcx(xml: string): Raw[] {
  const out: Raw[] = [];
  let depth = -1;
  for (const m of xml.matchAll(/<navPoint\b[^>]*>|<\/navPoint>|<navLabel\b[^>]*>([\s\S]*?)<\/navLabel>\s*<content\b([^>]*)\/?>/gi)) {
    if (/^<navPoint/i.test(m[0])) depth++;
    else if (/^<\/navPoint/i.test(m[0])) depth--;
    else {
      const href = attrs(`<c ${m[2] ?? ''}>`).src;
      const label = clean(textOf(m[1] ?? '', 'text') || (m[1] ?? ''));
      if (href && label) out.push({ label, href, depth: Math.max(0, depth) });
    }
  }
  return out;
}

/**
 * Converte o texto do arquivo de sumário em entradas ligadas aos capítulos.
 * Links para fora da espinha (ou sem texto) são descartados; repetidos seguidos para o mesmo capítulo e rótulo também.
 */
export function parseToc(text: string, tocPath: string, spinePaths: string[]): TocEntry[] {
  const isNcx = /<ncx\b/i.test(text) || tags(text, 'navPoint').length > 0;
  const raw = isNcx ? rawFromNcx(text) : rawFromNav(text);
  const out: TocEntry[] = [];
  for (const r of raw) {
    const target = spinePaths.indexOf(resolvePath(tocPath, r.href));
    if (target < 0) continue;
    const prev = out[out.length - 1];
    if (prev && prev.target === target && prev.label === r.label) continue;
    out.push({ label: r.label, depth: Math.min(r.depth, 3), target });
  }
  return out;
}

/** Lê o sumário do livro. Sem sumário ou com erro, devolve lista vazia: o leitor funciona do mesmo jeito. */
export async function readToc(zip: ZipFile, pkg: EpubPackage): Promise<TocEntry[]> {
  if (!pkg.tocPath) return [];
  try {
    return parseToc(await zip.readText(pkg.tocPath), pkg.tocPath, pkg.spine.map((s) => s.path));
  } catch {
    return [];
  }
}
