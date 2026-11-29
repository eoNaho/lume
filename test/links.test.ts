import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveLink } from '../src/data/books/links';

const SPINE = ['OEBPS/text/c1.xhtml', 'OEBPS/text/c2.xhtml', 'OEBPS/notes.xhtml'];
const FROM = 'OEBPS/text/c1.xhtml';

test('link: outro capítulo, com e sem âncora, e caminho relativo com ..', () => {
  assert.deepEqual(resolveLink('c2.xhtml', FROM, SPINE), { kind: 'chapter', index: 1 });
  assert.deepEqual(resolveLink('c2.xhtml#nota%201', FROM, SPINE), { kind: 'chapter', index: 1, anchor: 'nota 1' });
  assert.deepEqual(resolveLink('../notes.xhtml#n3', FROM, SPINE), { kind: 'chapter', index: 2, anchor: 'n3' });
});

test('link: âncora no próprio capítulo', () => {
  assert.deepEqual(resolveLink('#fn1', FROM, SPINE), { kind: 'anchor', anchor: 'fn1' });
  assert.equal(resolveLink('#', FROM, SPINE), null);
});

test('link: externos abrem fora; esquemas perigosos e arquivos fora do livro são recusados', () => {
  assert.deepEqual(resolveLink('https://exemplo.com/x', FROM, SPINE), { kind: 'external', url: 'https://exemplo.com/x' });
  assert.deepEqual(resolveLink('mailto:a@b.com', FROM, SPINE), { kind: 'external', url: 'mailto:a@b.com' });
  assert.equal(resolveLink('javascript:alert(1)', FROM, SPINE), null);
  assert.equal(resolveLink('file:///etc/passwd', FROM, SPINE), null);
  assert.equal(resolveLink('nao-existe.xhtml', FROM, SPINE), null);
  assert.equal(resolveLink('', FROM, SPINE), null);
});

import { buildDocument } from '../src/data/books/epubRender';

test('a página do EPUB monta JavaScript válido e avisa sobre links', () => {
  const html = buildDocument('<p><a href="c2.xhtml#x">ir</a></p>', '', { theme: { bg: '#000', fg: '#fff', sub: '#999', highlight: '#a00' }, fontFamily: 'serif', fontSize: 17 }, { ratio: 0, highlights: [] });
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.doesNotThrow(() => new Function(scripts[scripts.length - 1]));
  assert.match(scripts[scripts.length - 1], /t:'link'/);
});
