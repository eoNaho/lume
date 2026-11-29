import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTags } from '../src/domain/tags';

test('tags: separa por vírgula/ponto e vírgula, tira repetidas e vazias', () => {
  assert.deepEqual(parseTags(' ficção, Clássico;ficção ,, '), ['ficção', 'Clássico']);
  assert.deepEqual(parseTags(''), []);
});

test('tags: limita quantidade e tamanho', () => {
  assert.equal(parseTags(Array.from({ length: 20 }, (_, i) => `t${i}`).join(',')).length, 12);
  assert.equal(parseTags('a'.repeat(40))[0].length, 24);
});
