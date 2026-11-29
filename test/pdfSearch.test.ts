import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEARCH_JS, buildPdfDocument } from '../src/data/books/pdfHtml';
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
  assert.match(scripts[2], /function loadOutline/);
});
