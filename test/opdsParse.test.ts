import assert from 'node:assert/strict';
import { test } from 'node:test';
import { absUrl, parseOpdsFeed, searchUrl } from '../src/data/opds/parse';

const FEED = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Casa</title>
  <link rel="next" href="/opds?page=2"/>
  <link rel="search" href="/opds/search?q={searchTerms}"/>
  <entry>
    <title>Duna</title>
    <author><name>Frank Herbert</name></author>
    <summary>Areia.</summary>
    <link rel="http://opds-spec.org/acquisition" href="files/duna.epub" type="application/epub+zip" length="12"/>
    <link rel="http://opds-spec.org/image" href="covers/duna.jpg"/>
  </entry>
  <entry>
    <title>Pastas</title>
    <link rel="subsection" href="section/ficcao"/>
  </entry>
</feed>`;

test('parseOpdsFeed extrai aquisição, capa, pasta e paginação', () => {
  const r = parseOpdsFeed(FEED, 'https://casa.local/opds');
  assert.equal(r.title, 'Casa');
  assert.equal(r.entries.length, 2);
  assert.equal(r.entries[0].title, 'Duna');
  assert.equal(r.entries[0].author, 'Frank Herbert');
  assert.equal(r.entries[0].files[0].format, 'epub');
  assert.equal(r.entries[0].files[0].url, 'https://casa.local/files/duna.epub');
  assert.equal(r.entries[0].cover, 'https://casa.local/covers/duna.jpg');
  assert.equal(r.entries[1].nav, 'https://casa.local/section/ficcao');
  assert.equal(r.next, 'https://casa.local/opds?page=2');
  assert.equal(searchUrl(r.search ?? '', 'calibre'), 'https://casa.local/opds/search?q=calibre');
});

test('absUrl resolve relativo à origem do catálogo', () => {
  assert.equal(absUrl('files/duna.epub', 'https://casa.local/opds'), 'https://casa.local/files/duna.epub');
});
