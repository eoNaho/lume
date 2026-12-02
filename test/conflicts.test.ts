import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectConflicts, docTitle, type Replaced } from '../src/data/sync/conflicts';

const rep = (over: Partial<Replaced>): Replaced => ({
  collection: 'books',
  id: 'b1',
  localJson: '{"title":"Duna","read":10}',
  remoteJson: '{"title":"Duna","read":50}',
  remoteDeleted: false,
  localDirty: false,
  ...over,
});

test('conflito: o que enviei e a nuvem sobrescreveu com outro conteúdo', () => {
  const c = detectConflicts([rep({})], new Set(['books/b1']), 99);
  assert.equal(c.length, 1);
  assert.equal(c[0].title, 'Duna');
  assert.equal(c[0].at, 99);
});

test('conflito: ignora o que eu não toquei e o que ficou idêntico', () => {
  assert.equal(detectConflicts([rep({})], new Set(), 1).length, 0); // mudança só de lá, sem edição minha
  assert.equal(detectConflicts([rep({ remoteJson: '{"title":"Duna","read":10}' })], new Set(['books/b1']), 1).length, 0);
});

test('conflito: edição local ainda não enviada e exclusão remota contam', () => {
  assert.equal(detectConflicts([rep({ localDirty: true })], new Set(), 1).length, 1);
  assert.equal(detectConflicts([rep({ remoteDeleted: true, remoteJson: '{}' })], new Set(['books/b1']), 1).length, 1);
});

test('título legível: title, name, quote ou o id', () => {
  assert.equal(docTitle('{"name":"Favoritos"}', 'x'), 'Favoritos');
  assert.equal(docTitle('{"quote":"uma frase"}', 'x'), 'uma frase');
  assert.equal(docTitle('{"a":1}', 'fallback'), 'fallback');
  assert.equal(docTitle('não é json', 'fallback'), 'fallback');
});

test('conflito: progresso de leitura nunca vira aviso (vence a página mais recente)', () => {
  const p = rep({ collection: 'progress', localJson: '{"id":"b1","read":10}', remoteJson: '{"id":"b1","read":50}', localDirty: true });
  assert.equal(detectConflicts([p], new Set(['progress/b1']), 1).length, 0);
});
