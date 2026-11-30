/**
 * Catálogo OPDS 1.2 (Atom) do servidor, para leitores como KOReader, Moon+ Reader e Librera.
 * Só montagem de XML: sem banco, sem rede. Os caminhos são absolutos na raiz do servidor (`/opds/...`).
 */
import type { PublicLibraryBook } from './store.js';

export const escapeXml = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '') // caracteres de controle quebram o XML
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const NAV = 'application/atom+xml;profile=opds-catalog;kind=navigation';
const ACQ = 'application/atom+xml;profile=opds-catalog;kind=acquisition';
type Links = (path: string) => string;
const legacy: Links = (path) => `/opds${path}`;

export function tokenLinks(token: string): Links {
  return (path) => `/v1/opds${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
}

const head = (id: string, title: string, updated: number, links: string, body: string) => `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/terms/" xmlns:opds="http://opds-spec.org/2010/catalog" xmlns:os="http://a9.com/-/spec/opensearch/1.1/">
  <id>${escapeXml(id)}</id>
  <title>${escapeXml(title)}</title>
  <updated>${new Date(updated).toISOString()}</updated>
  <author><name>Lume</name></author>
${links}
${body}
</feed>
`;

const link = (rel: string, href: string, type: string, title?: string) =>
  `  <link rel="${escapeXml(rel)}" href="${escapeXml(href)}" type="${escapeXml(type)}"${title ? ` title="${escapeXml(title)}"` : ''}/>`;

/** A raiz: aponta para a lista de livros e para a busca. */
export function rootFeed(now: number, href = legacy): string {
  const links = [
    link('self', href(''), NAV),
    link('start', href(''), NAV),
    link('search', href('/opensearch.xml'), 'application/opensearchdescription+xml', 'Buscar no Lume'),
  ].join('\n');
  const entry = `  <entry>
    <id>urn:lume:opds:books</id>
    <title>Catálogo do servidor</title>
    <updated>${new Date(now).toISOString()}</updated>
    <content type="text">Todos os livros, dos mais recentes aos mais antigos.</content>
${link('http://opds-spec.org/sort/new', href('/books'), ACQ)}
  </entry>`;
  const facets = href === legacy ? [] : [navigationEntry('Autores', href('/authors'), now), navigationEntry('Gêneros', href('/genres'), now)];
  return head('urn:lume:opds:root', 'Lume', now, links, [entry, ...facets].join('\n'));
}

export function openSearchXml(href = legacy): string {
  const path = href === legacy ? '/books' : '/search';
  return `<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>Lume</ShortName>
  <Description>Buscar livros no catálogo do Lume</Description>
  <InputEncoding>UTF-8</InputEncoding>
  <Url type="${ACQ}" template="${escapeXml(href(`${path}?q={searchTerms}`))}"/>
</OpenSearchDescription>
`;
}

function navigationEntry(title: string, url: string, now: number, type = NAV): string {
  // Nunca coloque a URL nos identificadores do Atom: ela pode carregar o token.
  return `  <entry>
    <id>urn:lume:opds:nav:${escapeXml(encodeURIComponent(title))}</id>
    <title>${escapeXml(title)}</title>
    <updated>${new Date(now).toISOString()}</updated>
${link('subsection', url, type)}
  </entry>`;
}

export function facetsFeed(names: string[], field: 'author' | 'genre', offset: number, limit: number, now: number, href: Links): string {
  const path = field === 'author' ? '/authors' : '/genres';
  const title = field === 'author' ? 'Autores' : 'Gêneros';
  const page = (at: number) => href(at ? `${path}?offset=${at}` : path);
  const links = [link('self', page(offset), NAV), link('start', href(''), NAV), link('up', href(''), NAV)];
  if (names.length > limit) links.push(link('next', page(offset + limit), NAV));
  if (offset > 0) links.push(link('previous', page(Math.max(0, offset - limit)), NAV));
  const entries = names.slice(0, limit).map((name) => navigationEntry(name, href(`/books?${field}=${encodeURIComponent(name)}`), now, ACQ));
  return head(`urn:lume:opds:${field}:${offset}`, title, now, links.join('\n'), entries.join('\n'));
}

function entry(b: PublicLibraryBook, href: Links): string {
  const lines = [
    `  <entry>`,
    `    <id>urn:lume:book:${escapeXml(b.id)}</id>`,
    `    <title>${escapeXml(b.title)}</title>`,
    `    <updated>${new Date(b.addedAt).toISOString()}</updated>`,
  ];
  if (b.author) lines.push(`    <author><name>${escapeXml(b.author)}</name></author>`);
  if (b.language) lines.push(`    <dc:language>${escapeXml(b.language)}</dc:language>`);
  if (b.genre) lines.push(`    <category term="${escapeXml(b.genre)}" label="${escapeXml(b.genre)}"/>`);
  if (b.description) lines.push(`    <content type="text">${escapeXml(b.description.slice(0, 1000))}</content>`);
  const mime = b.format === 'epub' ? 'application/epub+zip' : b.format === 'pdf' ? 'application/pdf' : 'application/vnd.comicbook+zip';
  lines.push(link('http://opds-spec.org/acquisition', href(`/books/${b.id}/file`), mime).replace('  <link', '    <link'));
  if (b.hasCover) {
    lines.push(link('http://opds-spec.org/image', href(`/books/${b.id}/cover`), 'image/jpeg').replace('  <link', '    <link'));
    lines.push(link('http://opds-spec.org/image/thumbnail', href(`/books/${b.id}/cover`), 'image/jpeg').replace('  <link', '    <link'));
  }
  lines.push(`  </entry>`);
  return lines.join('\n');
}

/** Uma página de livros, com "próxima" quando houver mais. */
export function booksFeed(books: PublicLibraryBook[], opts: {
  q: string; offset: number; limit: number; total: number; now: number; author?: string; genre?: string;
}, href = legacy): string {
  const { q, offset, limit, total, now, author, genre } = opts;
  const page = (o: number) => href(`/${href !== legacy && q ? 'search' : 'books'}?${new URLSearchParams({
    ...(q ? { q } : {}), ...(author ? { author } : {}), ...(genre ? { genre } : {}), ...(o ? { offset: String(o) } : {}),
  }).toString()}`.replace(/\?$/, ''));
  const links = [
    link('self', page(offset), ACQ),
    link('start', href(''), NAV),
    link('up', href(author ? '/authors' : genre ? '/genres' : ''), NAV),
    link('search', href('/opensearch.xml'), 'application/opensearchdescription+xml', 'Buscar no Lume'),
  ];
  if (offset + limit < total) links.push(link('next', page(offset + limit), ACQ));
  if (offset > 0) links.push(link('previous', page(Math.max(0, offset - limit)), ACQ));
  const meta = `  <os:totalResults>${total}</os:totalResults>\n  <os:itemsPerPage>${limit}</os:itemsPerPage>\n  <os:startIndex>${offset + 1}</os:startIndex>`;
  const title = q ? `Busca: ${q}` : author || genre || 'Catálogo do servidor';
  const id = [q, author ?? '', genre ?? ''].filter(Boolean).map(encodeURIComponent).join(':');
  return head(`urn:lume:opds:books:${id}:${offset}`, title, now, `${links.join('\n')}\n${meta}`, books.map((book) => entry(book, href)).join('\n'));
}
