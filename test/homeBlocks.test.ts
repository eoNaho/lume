import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveBlock, orderBlocks } from '../src/domain/homeBlocks';

test('ordem do Início: respeita o que foi salvo, põe ids novos no fim e descarta os que sumiram', () => {
  assert.deepEqual(orderBlocks(['a', 'b', 'c'], []), ['a', 'b', 'c']);
  assert.deepEqual(orderBlocks(['a', 'b', 'c'], ['c', 'a']), ['c', 'a', 'b']);
  assert.deepEqual(orderBlocks(['a', 'b'], ['x', 'b', 'b', 'a']), ['b', 'a']);
});

test('mover bloco: troca com o vizinho e para nas pontas', () => {
  assert.deepEqual(moveBlock(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']);
  assert.deepEqual(moveBlock(['a', 'b', 'c'], 'c', 1), ['a', 'b', 'c']);
  assert.deepEqual(moveBlock(['a', 'b', 'c'], 'z', 1), ['a', 'b', 'c']);
});
