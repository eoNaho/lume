import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import { wrapHtmlAsEpub } from '../src/library/mobi.js';

test('wrapHtmlAsEpub gera um EPUB mínimo com o texto', () => {
  const zip = wrapHtmlAsEpub('Duna <x>', '<p>Olá</p>');
  const files = unzipSync(zip);
  assert.equal(new TextDecoder().decode(files.mimetype), 'application/epub+zip');
  assert.match(new TextDecoder().decode(files['OEBPS/content.opf']), /Duna x/);
  assert.match(new TextDecoder().decode(files['OEBPS/text.xhtml']), /Olá/);
});
