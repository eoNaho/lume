import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBackup, countDocs, parseBackup } from '../src/data/backup';

const ALLOWED = ['books', 'notes'];

test('backup: ida e volta preserva os documentos', () => {
  const text = buildBackup({ books: [{ id: 'b1' }, { id: 'b2' }], notes: [{ id: 'n1' }] }, 1234);
  const back = parseBackup(text, ALLOWED);
  assert.equal(back.createdAt, 1234);
  assert.deepEqual(back.collections.books, [{ id: 'b1' }, { id: 'b2' }]);
  assert.equal(countDocs(back.collections), 3);
});

test('backup: ignora coleção desconhecida e documento sem id', () => {
  const text = JSON.stringify({ app: 'lume', version: 1, createdAt: 1, collections: { books: [{ id: 'a' }, { x: 1 }, null, { id: '' }], segredo: [{ id: 'z' }] } });
  const back = parseBackup(text, ALLOWED);
  assert.deepEqual(Object.keys(back.collections), ['books']);
  assert.deepEqual(back.collections.books, [{ id: 'a' }]);
});

test('backup: recusa arquivo que não é do Lume ou de versão futura', () => {
  assert.throws(() => parseBackup('isso não é json', ALLOWED), /JSON válido/);
  assert.throws(() => parseBackup('{"app":"outro","collections":{}}', ALLOWED), /não é um backup do Lume/);
  assert.throws(() => parseBackup('{"app":"lume","version":99,"collections":{}}', ALLOWED), /versão mais nova/);
});
