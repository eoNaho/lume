/**
 * Feed OPDS 1.x (Atom). O app usa isto para catálogos externos (Calibre-Web, Kavita, Standard Ebooks);
 * o servidor tem o mesmo extrator para as fontes cadastradas pelo admin.
 */

export type OpdsFormat = 'epub' | 'pdf' | 'cbz';

export interface OpdsFile {
  format: OpdsFormat;
  url: string;
  size?: number;
}

export interface OpdsEntry {
  title: string;
  author: string;
  language: string;
  year?: number;
  description?: string;
  cover?: string;
  files: OpdsFile[];
  /** Subseção do catálogo (sem arquivo). */
  nav?: string;
}

const ACQ = 'http://opds-spec.org/acquisition';
const TYPE: Record<string, OpdsFormat> = {
  'application/epub+zip': 'epub',
  'application/pdf': 'pdf',
  'application/x-cbz': 'cbz',
  'application/vnd.comicbook+zip': 'cbz',
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
const text = (s: string) => decode(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? '');
  return out;
}
const linksOf = (xml: string) => [...xml.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => attrs(m[1]));
const tagText = (xml: string, name: string) => {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
  return m ? text(m[1]) : '';
};

export const absUrl = (href: string, base: string) => {
  try {
    return new URL(href, base).toString();
  } catch {
    return '';
  }
};

export function parseOpdsFeed(xml: string, base: string): { title: string; entries: OpdsEntry[]; next: string | null; search: string | null } {
  const entries: OpdsEntry[] = [];
  for (const m of xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)) {
    const e = m[0];
    const files: OpdsFile[] = [];
    let cover: string | undefined;
    let nav: string | undefined;
    for (const l of linksOf(e)) {
      const rel = l.rel ?? '';
      const href = l.href ? absUrl(l.href, base) : '';
      if (!href) continue;
      if (rel.startsWith(ACQ)) {
        const format = TYPE[(l.type ?? '').split(';')[0].trim().toLowerCase()];
        if (format && !files.some((f) => f.format === format)) files.push({ format, url: href, size: Number(l.length) || undefined });
      } else if (rel === 'http://opds-spec.org/image' || (rel === 'http://opds-spec.org/image/thumbnail' && !cover)) {
        cover = href;
      } else if ((rel === 'subsection' || rel === 'http://opds-spec.org/subsection') && !nav) {
        nav = href;
      }
    }
    if (files.length === 0 && !nav) continue;
    const author = [...e.matchAll(/<author\b[\s\S]*?<name\b[^>]*>([\s\S]*?)<\/name>/gi)].map((a) => text(a[1])).filter(Boolean).join('; ');
    const year = Number(/(\d{4})/.exec(tagText(e, 'dc:issued') || tagText(e, 'published'))?.[1]);
    entries.push({
      title: tagText(e, 'title') || 'Sem título',
      author,
      language: tagText(e, 'dc:language') || tagText(e, 'dcterms:language'),
      year: Number.isFinite(year) ? year : undefined,
      description: (tagText(e, 'summary') || tagText(e, 'content')).slice(0, 1000) || undefined,
      cover,
      files,
      nav,
    });
  }
  const search = linksOf(xml).find((l) => l.rel === 'search' && l.href);
  const next = linksOf(xml).find((x) => x.rel === 'next' && x.href);
  return {
    title: tagText(xml, 'title') || 'Catálogo',
    entries,
    next: next?.href ? absUrl(next.href, base) : null,
    search: search?.href ? absUrl(search.href, base) : null,
  };
}

export function searchUrl(template: string, query: string) {
  return template.replace('{searchTerms}', encodeURIComponent(query)).replace('{searchTerms?}', encodeURIComponent(query));
}
