import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDuplicate } from '../src/data/books/duplicates';

test('duplicados: mesmo nome e mesmo tamanho é repetido, tamanho diferente não é', () => {
  const have = [{ uri: 'Dom Casmurro.EPUB', size: 1000 }, { uri: 'outro.pdf' }];
  assert.ok(findDuplicate(have, 'dom casmurro.epub', 1000));
  assert.equal(findDuplicate(have, 'Dom Casmurro.epub', 2000), undefined);
});

test('duplicados: sem tamanho conhecido, vale o nome', () => {
  const have = [{ uri: 'outro.pdf' }];
  assert.ok(findDuplicate(have, 'outro.pdf', 5));
  assert.equal(findDuplicate(have, 'novo.pdf', 5), undefined);
  assert.equal(findDuplicate([{ uri: undefined }], 'x.pdf'), undefined);
});
