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
export function rootFeed(now: number): string {
  const links = [
    link('self', '/opds', NAV),
    link('start', '/opds', NAV),
    link('search', '/opds/opensearch.xml', 'application/opensearchdescription+xml', 'Buscar no Lume'),
  ].join('\n');
  const entry = `  <entry>
    <id>urn:lume:opds:books</id>
    <title>Catálogo do servidor</title>
    <updated>${new Date(now).toISOString()}</updated>
    <content type="text">Todos os livros, dos mais recentes aos mais antigos.</content>
${link('http://opds-spec.org/sort/new', '/opds/books', ACQ)}
  </entry>`;
  return head('urn:lume:opds:root', 'Lume', now, links, entry);
}

export function openSearchXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>Lume</ShortName>
  <Description>Buscar livros no catálogo do Lume</Description>
  <InputEncoding>UTF-8</InputEncoding>
  <Url type="${ACQ}" template="/opds/books?q={searchTerms}"/>
</OpenSearchDescription>
`;
}

function entry(b: PublicLibraryBook): string {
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
  lines.push(link('http://opds-spec.org/acquisition', `/opds/books/${b.id}/file`, mime).replace('  <link', '    <link'));
  if (b.hasCover) {
    lines.push(link('http://opds-spec.org/image', `/opds/books/${b.id}/cover`, 'image/jpeg').replace('  <link', '    <link'));
    lines.push(link('http://opds-spec.org/image/thumbnail', `/opds/books/${b.id}/cover`, 'image/jpeg').replace('  <link', '    <link'));
  }
  lines.push(`  </entry>`);
  return lines.join('\n');
}

/** Uma página de livros, com "próxima" quando houver mais. */
export function booksFeed(books: PublicLibraryBook[], opts: { q: string; offset: number; limit: number; total: number; now: number }): string {
  const { q, offset, limit, total, now } = opts;
  const href = (o: number) => `/opds/books?${new URLSearchParams({ ...(q ? { q } : {}), ...(o ? { offset: String(o) } : {}) }).toString()}`.replace(/\?$/, '');
  const links = [
    link('self', href(offset), ACQ),
    link('start', '/opds', NAV),
    link('up', '/opds', NAV),
    link('search', '/opds/opensearch.xml', 'application/opensearchdescription+xml', 'Buscar no Lume'),
  ];
  if (offset + limit < total) links.push(link('next', href(offset + limit), ACQ));
  if (offset > 0) links.push(link('previous', href(Math.max(0, offset - limit)), ACQ));
  const meta = `  <os:totalResults>${total}</os:totalResults>\n  <os:itemsPerPage>${limit}</os:itemsPerPage>\n  <os:startIndex>${offset + 1}</os:startIndex>`;
  return head(`urn:lume:opds:books:${q}:${offset}`, q ? `Busca: ${q}` : 'Catálogo do servidor', now, `${links.join('\n')}\n${meta}`, books.map(entry).join('\n'));
}
