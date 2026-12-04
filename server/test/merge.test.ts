import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeSearch, relevance } from '../src/providers/merge.js';
import type { ProviderBook } from '../src/providers/types.js';

const book = (title: string, author: string, extra: Partial<ProviderBook> = {}): ProviderBook => ({
  ref: `${title}|${author}`, title, author, language: 'pt', files: [{ format: 'epub' }], ...extra,
});

test('relevância: título exato > começo > contém > palavras > autor', () => {
  const q = 'dom casmurro';
  assert.equal(relevance(q, book('Dom Casmurro', 'Machado de Assis')), 100);
  assert.equal(relevance(q, book('Dom Casmurro: edição comentada', 'X')), 100);
  assert.equal(relevance(q, book('Dom Casmurro e outros', 'X')), 75);
  assert.equal(relevance(q, book('O enigma de Dom Casmurro', 'X')), 60);
  assert.equal(relevance(q, book('Casmurro, Dom', 'X')), 50);
  assert.equal(relevance('casmurro machado', book('Dom Casmurro', 'Machado de Assis')), 40);
  assert.equal(relevance('DÔM CASMURRO', book('dom casmurro', 'x')), 100);
  assert.equal(relevance(q, book('Iracema', 'José de Alencar')), 0);
});

test('lista única: mais relevante primeiro, mesmo que venha no fim de uma fonte', () => {
  const merged = mergeSearch('iracema', [
    { provider: 'a', items: [book('Senhora', 'José de Alencar'), book('Lucíola', 'José de Alencar'), book('Iracema', 'José de Alencar')] },
    { provider: 'b', items: [book('Alencar: uma biografia', 'Fulano')] },
  ]);
  assert.equal(merged[0].book.title, 'Iracema');
  assert.equal(merged.length, 4);
});

test('mesma obra em duas fontes vira um resultado, preferindo a que tem download', () => {
  const merged = mergeSearch('dom casmurro', [
    { provider: 'catalogo', items: [book('Dom Casmurro', 'Machado de Assis', { canDownload: false, files: [] })] },
    { provider: 'gutenberg', items: [book('Dom Casmurro', 'Assis, Machado de')] },
    { provider: 'opds', items: [book('Dom Casmurro', 'Outro Autor')] },
  ]);
  const top = merged[0];
  assert.equal(top.provider, 'gutenberg');
  assert.deepEqual(top.also.map((x) => x.provider), ['catalogo']);
  // autor diferente: não é a mesma obra
  assert.ok(merged.some((m) => m.provider === 'opds'));
  assert.equal(merged.length, 2);
});

test('duas edições na mesma fonte continuam separadas; busca vazia mantém a ordem intercalada', () => {
  const same = mergeSearch('x', [{ provider: 'a', items: [book('Iracema', 'Alencar'), book('Iracema', 'Alencar', { ref: 'outra' })] }]);
  assert.equal(same.length, 2);
  const empty = mergeSearch('', [
    { provider: 'a', items: [book('A1', 'x'), book('A2', 'x')] },
    { provider: 'b', items: [book('B1', 'y'), book('B2', 'y')] },
  ]);
  assert.deepEqual(empty.map((m) => m.book.title), ['A1', 'B1', 'A2', 'B2']);
});
