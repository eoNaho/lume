import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseToc } from '../src/data/books/toc';

const SPINE = ['OEBPS/text/c1.xhtml', 'OEBPS/text/c2.xhtml', 'OEBPS/text/c3.xhtml'];

test('sumário EPUB 3: níveis, fragmentos, entidades e links fora da espinha', () => {
  const nav = `<html><body>
    <nav epub:type="landmarks"><ol><li><a href="text/c1.xhtml">Início</a></li></ol></nav>
    <nav epub:type="toc"><ol>
      <li><a href="text/c1.xhtml#a">Um &amp; Dois</a>
        <ol><li><a href="text/c2.xhtml#x"><span>Sub</span> capítulo</a></li></ol>
      </li>
      <li><a href="text/c3.xhtml">Três</a></li>
      <li><a href="https://exemplo.com/fora">Fora</a></li>
    </ol></nav></body></html>`;
  const toc = parseToc(nav, 'OEBPS/nav.xhtml', SPINE);
  assert.deepEqual(toc, [
    { label: 'Um & Dois', depth: 0, target: 0 },
    { label: 'Sub capítulo', depth: 1, target: 1 },
    { label: 'Três', depth: 0, target: 2 },
  ]);
});

test('sumário EPUB 2 (NCX): navPoints aninhados e caminho relativo', () => {
  const ncx = `<?xml version="1.0"?><ncx><navMap>
    <navPoint id="a"><navLabel><text>Parte I</text></navLabel><content src="text/c1.xhtml"/>
      <navPoint id="b"><navLabel><text>Cap. 1</text></navLabel><content src="text/c2.xhtml#s1"/></navPoint>
    </navPoint>
    <navPoint id="c"><navLabel><text>Cap. 2</text></navLabel><content src="text/c3.xhtml"/></navPoint>
  </navMap></ncx>`;
  const toc = parseToc(ncx, 'OEBPS/toc.ncx', SPINE);
  assert.deepEqual(toc.map((t) => [t.label, t.depth, t.target]), [
    ['Parte I', 0, 0],
    ['Cap. 1', 1, 1],
    ['Cap. 2', 0, 2],
  ]);
});

test('sumário: arquivo sem links devolve lista vazia', () => {
  assert.deepEqual(parseToc('<html><body>nada</body></html>', 'OEBPS/nav.xhtml', SPINE), []);
});
