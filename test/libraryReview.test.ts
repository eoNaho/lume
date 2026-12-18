import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findReviewDuplicates } from '../src/domain/libraryReview';

const book = (id: string, extra: Record<string, string | number> = {}) => ({ id, title: 'O Hobbit', author: 'Tolkien', ...extra });

test('revisão sugere pares por ISBN, título e arquivo sem juntar ISBNs distintos', () => {
  const a = book('a', { isbn: '9780261102217' });
  const b = book('b', { isbn: '0261102214' });
  const c = book('c', { isbn: '9780547928227' });
  const d = book('d', { title: 'O Hóbbít' });
  const pairs = findReviewDuplicates([a, b, c, d]);
  assert.ok(pairs.some((p) => p.first.id === 'a' && p.second.id === 'b' && p.reason === 'isbn'));
  assert.ok(pairs.some((p) => p.first.id === 'a' && p.second.id === 'd' && p.reason === 'title'));
  assert.ok(!pairs.some((p) => p.first.id === 'a' && p.second.id === 'c'));
  assert.equal(findReviewDuplicates([book('1', { title: 'A', uri: 'x.epub', size: 10 }), book('2', { title: 'B', uri: 'X.EPUB', size: 10 })])[0].reason, 'file');
});

test('revisão prioriza ISBN, evita repetir pares e separa arquivos de tamanhos diferentes', () => {
  const same = { uri: 'mesmo.epub', isbn: '9780261102217' };
  const rows = findReviewDuplicates([book('a', same), book('b', same), book('c', { ...same, isbn: '9780547928227' })]);
  assert.deepEqual(rows.map(p => [p.first.id, p.second.id, p.reason]), [['a', 'b', 'isbn']]);
  assert.equal(findReviewDuplicates([book('a', { uri: 'x', size: 1 }), book('b', { title: 'Outro', uri: 'X', size: 2 })]).length, 0);
});
