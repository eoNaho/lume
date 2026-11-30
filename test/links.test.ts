import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { resolveLink } from '../src/data/books/links';
import { EpubReferences, type EpubPosition } from '../src/data/books/epubNavigation';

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

test('referências em dois capítulos voltam na ordem inversa sem reportar páginas de consulta', () => {
  const references = new EpubReferences();
  const main = { index: 1, position: { ratio: 0.2, paragraph: { index: 6, viewportOffset: 100 } } };
  const note = { index: 8, position: { ratio: 0.7 } };
  const updates: boolean[] = [];
  const report = (rebase: boolean) => updates.push(rebase);
  references.follow(main);
  references.report(report);
  references.follow(note);
  references.report(report);
  assert.deepEqual(references.back(), note);
  references.report(report);
  assert.deepEqual(references.back(), main);
  references.report(report, true);
  assert.deepEqual(updates, [true]);
});

function chapterBridge(position: EpubPosition, paragraphTop: number) {
  const opts = { theme: { bg: '#000', fg: '#fff', sub: '#999', highlight: '#a00' }, fontFamily: 'serif', fontSize: 24 };
  const html = buildDocument('', '', opts, { ...position, highlights: [], documentId: 9 });
  const messages: { t: string; p?: EpubPosition; v?: number }[] = [];
  let click: (e: unknown) => void = () => {};
  const window = {
    scrollY: 0,
    innerHeight: 300,
    scrollTo: (_x: number, y: number) => { window.scrollY = y; },
    ReactNativeWebView: { postMessage: (raw: string) => messages.push(JSON.parse(raw)) },
    addEventListener: () => {},
  };
  const paragraph = { getBoundingClientRect: () => ({ top: paragraphTop - window.scrollY }) };
  const element = () => ({ className: '', textContent: '', style: {}, classList: { add: () => {}, remove: () => {} }, setAttribute: () => {}, appendChild: () => {}, addEventListener: () => {} });
  const document = {
    readyState: 'complete',
    body: element(),
    createElement: element,
    documentElement: { scrollHeight: 1300 },
    querySelectorAll: () => [paragraph],
    querySelector: () => null,
    addEventListener: (type: string, fn: typeof click) => { if (type === 'click') click = fn; },
  };
  for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    runInNewContext(script, { window, document, setTimeout: (f: () => void) => f(), requestAnimationFrame: (f: () => void) => f() });
  }
  const link = { getAttribute: () => '#nota', closest: () => paragraph };
  click({ target: { closest: () => link }, preventDefault: () => {} });
  return { scrollY: window.scrollY, link: messages.find((m) => m.t === 'link') };
}

test('o link na mesma página captura o parágrafo e o restaura após a fonte mudar', () => {
  const original = chapterBridge({ ratio: 0.2 }, 280);
  assert.deepEqual(original.link?.p, { ratio: 0.2, paragraph: { index: 0, viewportOffset: 80 } });
  assert.equal(original.link?.v, 9);
  assert.equal(chapterBridge(original.link!.p!, 480).scrollY, 400);
});
