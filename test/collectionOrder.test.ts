import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reorderedIds, sortCollections } from '../src/domain/collections';
import type { Collection } from '../src/domain/types';

const c = (id: string, name: string, order?: number): Collection => ({ id, name, order, bookIds: [], color: '#000', onColor: '#fff' });

test('coleções: as com posição vêm primeiro, o resto por nome', () => {
  const list = [c('z', 'Zebra'), c('a', 'Alfa'), c('m', 'Meio', 1), c('k', 'K', 0)];
  assert.deepEqual(sortCollections(list).map((x) => x.id), ['k', 'm', 'a', 'z']);
});

test('coleções: subir e descer troca com a vizinha e para nas pontas', () => {
  const sorted = [c('a', 'A'), c('b', 'B'), c('c', 'C')];
  assert.deepEqual(reorderedIds(sorted, 'b', -1), ['b', 'a', 'c']);
  assert.deepEqual(reorderedIds(sorted, 'c', 1), ['a', 'b', 'c']);
  assert.deepEqual(reorderedIds(sorted, 'x', 1), ['a', 'b', 'c']);
});
