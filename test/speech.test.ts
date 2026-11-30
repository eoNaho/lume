import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chunkSpeech } from '../src/data/books/speech';

test('texto curto vira um pedaço só, com espaços normalizados', () => {
  assert.deepEqual(chunkSpeech('  Era   uma vez.\n\nFim.  '), ['Era uma vez. Fim.']);
});

test('texto vazio não gera pedaços', () => {
  assert.deepEqual(chunkSpeech(''), []);
  assert.deepEqual(chunkSpeech('  \n \n '), []);
});

test('nenhum pedaço passa do limite e nenhum texto se perde', () => {
  const text = Array.from({ length: 60 }, (_, i) => `Esta é a frase número ${i}, com um tamanho razoável.`).join(' ');
  const chunks = chunkSpeech(text, 200);
  assert.ok(chunks.length > 5);
  assert.ok(chunks.every((c) => c.length <= 200));
  assert.equal(chunks.join(' '), text);
});

test('corta no fim da frase, não no meio dela', () => {
  const chunks = chunkSpeech('Primeira frase aqui. Segunda frase aqui. Terceira frase aqui.', 45);
  assert.deepEqual(chunks, ['Primeira frase aqui. Segunda frase aqui.', 'Terceira frase aqui.']);
});

test('frase gigante sem pontuação é cortada em palavras', () => {
  const text = 'palavra '.repeat(300).trim();
  const chunks = chunkSpeech(text, 100);
  assert.ok(chunks.every((c) => c.length <= 100));
  assert.ok(chunks.every((c) => c.split(' ').every((w) => w === 'palavra')));
  assert.equal(chunks.join(' '), text);
});

test('pontuação e reticências ficam no pedaço', () => {
  assert.deepEqual(chunkSpeech('Será? Sim! Talvez… Não.', 12), ['Será? Sim!', 'Talvez… Não.']);
});

test('uma palavra maior que o limite ainda é cortada', () => {
  const chunks = chunkSpeech('x'.repeat(250), 100);
  assert.ok(chunks.every((c) => c.length <= 100));
  assert.equal(chunks.join(''), 'x'.repeat(250));
});
