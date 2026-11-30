import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findOffline, parseDictionary } from '../src/data/dictionary/offline';
import { cleanLookup, cleanWord, fold, lookupKeys } from '../src/data/dictionary/words';
import { parseWiktionary, wiktionaryUrl } from '../src/data/dictionary/wiktionary';

test('cleanWord tira pontuação das pontas e recusa mais de uma palavra', () => {
  assert.equal(cleanWord('«casa»,'), 'casa');
  assert.equal(cleanWord("  d'água. "), "d'água");
  assert.equal(cleanWord('guarda-chuva!'), 'guarda-chuva');
  assert.equal(cleanWord('duas palavras'), '');
  assert.equal(cleanWord('123'), '');
  assert.equal(cleanWord('a'.repeat(41)), '');
  assert.equal(cleanWord('...'), '');
});

test('lookupKeys tenta a palavra e depois a forma base', () => {
  assert.equal(lookupKeys('Casa')[0], 'casa');
  assert.ok(lookupKeys('casas').includes('casa'));
  assert.ok(lookupKeys('limões').includes('limão'));
  assert.ok(lookupKeys('animais').includes('animal'));
  assert.ok(lookupKeys('cities').includes('city'));
  assert.ok(lookupKeys('boxes').includes('box'));
  assert.ok(lookupKeys("book's").includes('book'));
  assert.ok(lookupKeys('walking').includes('walk'));
  assert.ok(lookupKeys('baked').includes('bake'));
  assert.ok(!lookupKeys('pass').includes('pas')); // "ss" não é plural
});

test('consulta expressões sem alterar a forma', () => {
  assert.equal(cleanLookup(' «de  repente» '), 'de repente');
  assert.deepEqual(lookupKeys('de repente'), ['de repente']);
  assert.equal(cleanLookup('a'.repeat(81)), '');
});

test('fold ignora acento e maiúscula', () => {
  assert.equal(fold('Ação'), 'acao');
});

test('dicionário JSON em objeto, com string, lista e objeto', () => {
  const d = parseDictionary('{"casa":"morada","livro":["obra impressa","volume"],"mesa":{"definition":"móvel"}}', 'x.json');
  assert.equal(d.size, 3);
  assert.deepEqual(findOffline(d, 'livro')?.defs, ['obra impressa', 'volume']);
  assert.deepEqual(findOffline(d, 'mesa')?.defs, ['móvel']);
});

test('dicionário JSON em lista, com nomes de campo alternativos', () => {
  const d = parseDictionary('[{"palavra":"sol","definicao":"astro"},{"word":"lua","definitions":["satélite"]}]', 'x.json');
  assert.deepEqual(findOffline(d, 'sol')?.defs, ['astro']);
  assert.deepEqual(findOffline(d, 'lua')?.defs, ['satélite']);
});

test('dicionário em texto com TAB soma linhas repetidas e ignora lixo', () => {
  const d = parseDictionary('﻿casa\tmorada\r\nsem tab\r\ncasa\tlar\r\n', 'x.tsv');
  assert.equal(d.size, 1);
  assert.deepEqual(findOffline(d, 'casa')?.defs, ['morada', 'lar']);
});

test('busca acha plural e ignora acento', () => {
  const d = parseDictionary('{"ação":"ato","limão":"fruta"}', 'x.json');
  assert.equal(findOffline(d, 'acao')?.word, 'ação');
  assert.equal(findOffline(d, 'limões')?.word, 'limão');
  assert.equal(findOffline(d, 'inexistente'), null);
});

test('arquivos inválidos dão erro em português', () => {
  assert.throws(() => parseDictionary('{quebrado', 'x.json'), /JSON válido/);
  assert.throws(() => parseDictionary('só texto', 'x.txt'), /nenhuma entrada/);
  assert.throws(() => parseDictionary('{}', 'x.json'), /nenhuma entrada/);
});

test('url do Wiktionary usa a edição e codifica a palavra', () => {
  const u = new URL(wiktionaryUrl('guarda-chuva é', 'pt'));
  assert.equal(u.host, 'pt.wiktionary.org');
  assert.equal(u.searchParams.get('titles'), 'guarda-chuva é');
  assert.equal(u.searchParams.get('origin'), '*');
});

const page = (extract: string) => ({ query: { pages: [{ title: 'x', extract }] } });

test('Wiktionary: separa por classe e descarta etimologia e tradução', () => {
  const r = parseWiktionary(page('== Português ==\n=== Substantivo ===\nmorada\nlar\n=== Etimologia ===\nDo latim casa\n=== Verbo ===\nabrigar\n=== Tradução ===\nhouse'));
  assert.deepEqual(r, [
    { heading: 'Substantivo', lines: ['morada', 'lar'] },
    { heading: 'Verbo', lines: ['abrigar'] },
  ]);
});

test('Wiktionary: página inexistente ou vazia dá null', () => {
  assert.equal(parseWiktionary({ query: { pages: [{ title: 'x', missing: true }] } }), null);
  assert.equal(parseWiktionary(page('   ')), null);
  assert.equal(parseWiktionary({}), null);
  assert.equal(parseWiktionary(null), null);
});

test('Wiktionary: limita linhas e tamanho de cada uma', () => {
  const many = Array.from({ length: 20 }, (_, i) => `def ${i}`).join('\n');
  const r = parseWiktionary(page(`=== Noun ===\n${many}`))!;
  assert.equal(r.reduce((n, s) => n + s.lines.length, 0), 8);
  const long = parseWiktionary(page(`=== Noun ===\n${'x'.repeat(500)}`))!;
  assert.ok(long[0].lines[0].length <= 280);
});
