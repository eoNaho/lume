import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupOf, singleGroups, spreadGroups } from '../src/data/books/comicSpreads';

test('capa sozinha e o resto em pares', () => {
  assert.deepEqual(spreadGroups(6, new Set()), [[0], [1, 2], [3, 4], [5]]);
});

test('página dupla fica sozinha e a anterior a ela também', () => {
  // 4 é dupla: 3 não pode fazer par com ela
  assert.deepEqual(spreadGroups(8, new Set([4])), [[0], [1, 2], [3], [4], [5, 6], [7]]);
  // 1 é dupla logo depois da capa
  assert.deepEqual(spreadGroups(4, new Set([1])), [[0], [1], [2, 3]]);
});

test('sem capa sozinha (quando a pessoa prefere) e casos pequenos', () => {
  assert.deepEqual(spreadGroups(4, new Set(), false), [[0, 1], [2, 3]]);
  assert.deepEqual(spreadGroups(1, new Set()), [[0]]);
  assert.deepEqual(spreadGroups(0, new Set()), []);
});

test('toda página aparece exatamente uma vez, na ordem', () => {
  for (const singles of [new Set<number>(), new Set([2, 3, 9]), new Set([0, 1, 2])]) {
    const flat = spreadGroups(12, singles).flat();
    assert.deepEqual(flat, Array.from({ length: 12 }, (_, i) => i));
  }
});

test('grupo de uma página, inclusive a segunda de um par', () => {
  const g = spreadGroups(6, new Set());
  assert.equal(groupOf(g, 0), 0);
  assert.equal(groupOf(g, 1), 1);
  assert.equal(groupOf(g, 2), 1);
  assert.equal(groupOf(g, 5), 3);
  assert.equal(groupOf(singleGroups(3), 2), 2);
});
