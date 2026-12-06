import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEARCH_JS, buildPdfDocument, isPdfHighlightRange } from '../src/data/books/pdfHtml';
import { findSnippets } from '../src/data/books/search';

// a busca que roda dentro da página do PDF precisa dar o mesmo resultado que a do app (EPUB)
const pageSnippets = new Function(`${SEARCH_JS}; return lumeSnippets;`)() as (t: string, q: string, max: number, ctx: number) => string[];

const CASES: [string, string][] = [
  ['Era uma vez uma AÇÃO heroica no fim da tarde, com muita ação.', 'acao'],
  ['Café, cafe, CAFÉ e cafeteira', 'café'],
  ['😀 emoji antes da palavra alvo e depois dela, alvo outra vez', 'alvo'],
  ['texto sem nada parecido', 'xyz'],
  ['aa aa aa aa aa', 'aa'],
  ['curta', 'a'],
];

test('busca no PDF (página) e no EPUB (app) dão o mesmo resultado', () => {
  for (const [text, q] of CASES) {
    assert.deepEqual(pageSnippets(text, q, 3, 40), findSnippets(text, q, 3, 40), `${q} em "${text}"`);
  }
});

test('busca no PDF: acha sem acento e mantém o trecho original', () => {
  const [hit] = pageSnippets('Uma ação heroica', 'ACAO', 3, 5);
  assert.match(hit, /ação/);
});

test('a página do PDF monta JavaScript válido (ponte com busca e sumário)', () => {
  const html = buildPdfDocument('/*pdfjs*/', '/*worker*/', { bg: '#000000', invert: true });
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 3);
  assert.doesNotThrow(() => new Function(scripts[2])); // só compila; não executa (não há DOM aqui)
  assert.match(scripts[2], /window\.__search=/);
  assert.match(scripts[2], /window\.__setZoom=/);
  assert.match(scripts[2], /window\.__loadRange=/);
  assert.match(scripts[2], /t:'range'/);
  assert.match(scripts[2], /window\.__pdfPassword=/);
  assert.match(scripts[2], /onPassword=/);
  assert.match(scripts[2], /t:'password'/);
  assert.match(scripts[2], /window\.__loadRange=function\(size,page,pw\)/);
  assert.match(scripts[2], /window\.__setCrop=/);
  assert.match(scripts[2], /t:'select'/);
  assert.match(scripts[2], /t:'chrome'/);
  assert.match(scripts[2], /function loadOutline/);
  assert.match(scripts[2], /renderTextLayer/);
  assert.match(scripts[2], /replace\(\/\\s\+/);
  assert.match(html, /data-color="blue"/);
});

test('a âncora PDF exige uma seleção ordenada e não vazia', () => {
  assert.equal(isPdfHighlightRange({ startSpan: 2, startOffset: 5, endSpan: 3, endOffset: 0 }), true);
  assert.equal(isPdfHighlightRange({ startSpan: 2, startOffset: 5, endSpan: 2, endOffset: 9 }), true);
  assert.equal(isPdfHighlightRange({ startSpan: 2, startOffset: 5, endSpan: 2, endOffset: 5 }), false);
  assert.equal(isPdfHighlightRange({ startSpan: 3, startOffset: 0, endSpan: 2, endOffset: 5 }), false);
  assert.equal(isPdfHighlightRange({ startSpan: 2, startOffset: -1, endSpan: 3, endOffset: 0 }), false);
});

// ---- palavra sob o dedo (toque longo no PDF) ----
import { WORD_AT_JS } from '../src/data/books/pdfHtml';
const wordAt = new Function(`${WORD_AT_JS}; return lumeWordAt;`)() as (
  boxes: { s: string; x: number; y: number; w: number; h: number }[],
  px: number,
  py: number,
) => { w: string; c: string } | null;

test('toque longo acha a palavra pela posição dentro do trecho', () => {
  // "uma casa bonita": 15 caracteres em 150 px, 10 px cada; linha de base em y=100, altura 20
  const boxes = [{ s: 'uma casa bonita', x: 50, y: 100, w: 150, h: 20 }];
  assert.equal(wordAt(boxes, 50 + 5 * 10 + 4, 95)?.w, 'casa');
  assert.equal(wordAt(boxes, 51, 95)?.w, 'uma');
  assert.equal(wordAt(boxes, 199, 95)?.w, 'bonita');
  assert.equal(wordAt(boxes, 120, 95)?.c, 'uma casa bonita');
});

test('toque longo em espaço, fora do texto ou em trecho vazio não acha nada', () => {
  const boxes = [{ s: 'uma casa', x: 0, y: 100, w: 80, h: 20 }, { s: '', x: 0, y: 140, w: 10, h: 20 }];
  assert.equal(wordAt(boxes, 35, 95), null); // o espaço entre as palavras
  assert.equal(wordAt(boxes, 500, 95), null);
  assert.equal(wordAt(boxes, 5, 300), null);
  assert.equal(wordAt(boxes, 5, 130), null);
});

test('palavras com acento, hífen e apóstrofo ficam inteiras', () => {
  const boxes = [{ s: 'guarda-chuva d’água ação', x: 0, y: 50, w: 240, h: 20 }];
  assert.equal(wordAt(boxes, 10, 45)?.w, 'guarda-chuva');
  assert.equal(wordAt(boxes, 150, 45)?.w, 'd’água');
  assert.equal(wordAt(boxes, 230, 45)?.w, 'ação');
});
