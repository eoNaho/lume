import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBackup, parseBackup } from '../src/data/backup';
import { canMoveCollection, collectionPath, collectionsUnder } from '../src/domain/collections';
import type { Collection } from '../src/domain/types';

const collection = (id: string, parentId?: string): Collection => ({
  id, name: id, parentId, bookIds: [], color: '#200000', onColor: '#ffffff',
});
const index = (...collections: Collection[]) => new Map(collections.map((c) => [c.id, c]));

test('coleções antigas continuam na raiz e subcoleções mantêm o caminho no backup', () => {
  const root = collection('Ficção');
  delete root.parentId;
  const child = { ...collection('Mistério', root.id), bookIds: ['bk1'] };
  const backup = buildBackup({ collections: [root, child] });
  const restored = parseBackup(backup, ['collections']).collections.collections as Collection[];
  const tree = index(...restored);
  assert.deepEqual(collectionsUnder(tree), [root]);
  assert.deepEqual(collectionsUnder(tree, root.id), [child]);
  assert.deepEqual(collectionPath(tree, child.id).map((c) => c.name), ['Ficção', 'Mistério']);
  assert.deepEqual(tree.get(child.id)?.bookIds, ['bk1']);
});

test('mover preserva a árvore e impede colocar uma coleção na própria subcoleção', () => {
  const tree = index(collection('A'), collection('B', 'A'), collection('C', 'B'), collection('D'));
  assert.equal(canMoveCollection(tree, 'A', 'A'), false);
  assert.equal(canMoveCollection(tree, 'A', 'C'), false);
  assert.equal(canMoveCollection(tree, 'B', 'ausente'), false);
  assert.equal(canMoveCollection(tree, 'B', 'D'), true);
});

test('pastas órfãs e ciclos recebidos do servidor continuam acessíveis na raiz', () => {
  const orphan = collection('Órfã', 'apagada');
  const a = collection('A', 'B');
  const b = collection('B', 'A');
  const tree = index(orphan, a, b);
  assert.deepEqual(collectionsUnder(tree), [orphan, a, b]);
  assert.equal(canMoveCollection(tree, orphan.id, a.id), false);
});
