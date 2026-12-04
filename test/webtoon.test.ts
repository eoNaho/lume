import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effectiveComicMode, looksLikeWebtoon, stripHeight } from '../src/data/books/webtoon';

const page = { width: 1000, height: 1500 };
const strip = { width: 800, height: 6000 };

test('webtoon: a maioria das páginas medidas são tiras compridas', () => {
  assert.equal(looksLikeWebtoon([strip, strip, page]), true);
  assert.equal(looksLikeWebtoon([strip, page, page]), false);
  assert.equal(looksLikeWebtoon([page, page]), false);
});

test('uma página só (ou medidas inválidas) não basta para decidir', () => {
  assert.equal(looksLikeWebtoon([strip]), false);
  assert.equal(looksLikeWebtoon([strip, { width: 0, height: 0 }]), false);
  assert.equal(looksLikeWebtoon([]), false);
});

test('a escolha da pessoa vence a detecção', () => {
  assert.equal(effectiveComicMode(undefined, true), 'webtoon');
  assert.equal(effectiveComicMode(undefined, false), 'pages');
  assert.equal(effectiveComicMode('pages', true), 'pages');
  assert.equal(effectiveComicMode('webtoon', false), 'webtoon');
});

test('altura na rolagem mantém a proporção', () => {
  assert.equal(stripHeight(400, strip), 3000);
  assert.equal(stripHeight(400, undefined), 600);
  assert.equal(stripHeight(400, { width: 0, height: 10 }), 600);
});
