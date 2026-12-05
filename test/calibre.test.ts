import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calibreBookPatch, parseCalibreOpf } from '../src/data/calibre';

const OPF = `<?xml version="1.0"?>
<package>
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>O Livro</dc:title>
    <dc:creator>Autora</dc:creator>
    <dc:identifier>9780140328721</dc:identifier>
    <dc:description><![CDATA[Uma <b>sinopse</b>]]></dc:description>
    <dc:language>pt</dc:language>
    <meta name="calibre:series" content="Série"/>
    <meta content="2" name="calibre:series_index"/>
  </metadata>
</package>`;

test('parseCalibreOpf lê título, série, isbn e arquivos legíveis', () => {
  const info = parseCalibreOpf(OPF, ['book.EPUB', 'cover.jpg', 'notes.txt', 'lixo.docx'], 'Author/O Livro (123)');
  assert.ok(info);
  assert.equal(info.title, 'O Livro');
  assert.equal(info.author, 'Autora');
  assert.equal(info.isbn, '9780140328721');
  assert.equal(info.series, 'Série');
  assert.equal(info.seriesIndex, 2);
  assert.equal(info.language, 'pt');
  assert.match(info.description ?? '', /sinopse/);
  assert.deepEqual(info.files, ['book.EPUB', 'notes.txt']);
  assert.equal(info.cover, 'cover.jpg');
});

test('calibreBookPatch não inventa série sem nome', () => {
  const info = parseCalibreOpf('<dc:title>Só</dc:title>', ['a.pdf']);
  assert.ok(info);
  const patch = calibreBookPatch(info);
  assert.equal(patch.title, 'Só');
  assert.equal(patch.series, undefined);
});
