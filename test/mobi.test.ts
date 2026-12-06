import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { embeddedEpub, looksLikeMobi, MobiError, mobiToEpub, wrapHtmlAsEpub } from '../src/data/books/mobi';

/** MOBI mínimo: cabeçalho PalmDB, um registro de texto sem compressão (compression = 1). */
function fakeMobi(text: string): Uint8Array {
  const head = new Uint8Array(78);
  head.set(strToU8('Livro de Teste').subarray(0, 32), 0);
  head.set(strToU8('BOOKMOBI'), 60);
  head[77] = 2; // recCount = 2 (big-endian)
  const pdoc = new Uint8Array(16);
  pdoc[1] = 1; // compression: sem compressão (big-endian)
  pdoc[9] = 1; // textRecords = 1 (big-endian)
  const body = strToU8(text);
  const offsets = [78 + 16, 78 + 16 + 16];
  const out = new Uint8Array(offsets[1] + body.length);
  out.set(head, 0);
  const view = new DataView(out.buffer);
  view.setUint32(78, offsets[0]);
  view.setUint32(86, offsets[1]); // cada registro usa 8 bytes na tabela (offset + atributos)
  out.set(pdoc, offsets[0]);
  out.set(body, offsets[1]);
  return out;
}

test('reconhece MOBI pelo cabeçalho e recusa outros formatos', () => {
  assert.equal(looksLikeMobi(fakeMobi('texto').subarray(0, 78)), true);
  assert.equal(looksLikeMobi(strToU8('%PDF-1.7')), false);
  assert.throws(() => mobiToEpub(strToU8('%PDF-1.7')), (e) => e instanceof MobiError && e.code === 'not_mobi');
});

test('MOBI clássico vira um EPUB com o texto como capítulo', () => {
  const epub = mobiToEpub(fakeMobi('<html><body><p>Era uma vez</p></body></html>'));
  const files = unzipSync(epub);
  assert.equal(new TextDecoder().decode(files.mimetype), 'application/epub+zip');
  const chapter = new TextDecoder().decode(files['OEBPS/text.xhtml']);
  assert.match(chapter, /Era uma vez/);
  assert.match(new TextDecoder().decode(files['OEBPS/content.opf']), /<dc:title>Livro de Teste<\/dc:title>/);
});

test('AZW3 com EPUB embutido sai direto, sem reescrever', () => {
  const inner = zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8('<container/>'),
  });
  const azw = new Uint8Array(64 + inner.length);
  azw.set(fakeMobi('x').subarray(0, 78), 0);
  azw.set(inner, 64);
  const found = embeddedEpub(azw);
  assert.ok(found && found.length === inner.length);
  assert.deepEqual(found, inner);
});

test('arquivo truncado ou sem texto dá erro claro', () => {
  const broken = new Uint8Array(100);
  broken.set(strToU8('BOOKMOBI'), 60);
  assert.throws(() => mobiToEpub(broken), (e) => e instanceof MobiError && e.code === 'empty');
});

test('recusa MOBI protegido, compressão desconhecida e índices inválidos', () => {
  const protectedBook = fakeMobi('texto');
  protectedBook[78 + 16 + 13] = 1;
  assert.throws(() => mobiToEpub(protectedBook), /protegido/);
  const compressed = fakeMobi('texto');
  compressed[78 + 16 + 1] = 3;
  assert.throws(() => mobiToEpub(compressed), /compressão/);
  const brokenIndex = fakeMobi('texto');
  new DataView(brokenIndex.buffer).setUint32(86, brokenIndex.length + 1);
  assert.throws(() => mobiToEpub(brokenIndex), /corrompido/);
});

test('wrapHtmlAsEpub escapa o título e cria a estrutura do EPUB', () => {
  const files = unzipSync(wrapHtmlAsEpub('A < B', '<p>oi</p>'));
  assert.match(new TextDecoder().decode(files['OEBPS/content.opf']), /<dc:title>A  B<\/dc:title>/);
  assert.match(new TextDecoder().decode(files['OEBPS/text.xhtml']), /<body><p>oi<\/p><\/body>/);
});
