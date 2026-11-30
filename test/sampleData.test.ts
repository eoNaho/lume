import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isEmptyPlan, isSampleBookId, planSamplePurge } from '../src/domain/sampleData';
import type { Book, Bookmark, Collection, Note, ReadingSession } from '../src/domain/types';

// 'sample' já não existe no tipo, mas versões antigas gravaram livros com esse formato
const book = (id: string, format = 'epub'): Book => ({
  id, title: id, author: 'a', genre: 'g', pages: 10, read: 0, rating: 0, description: '',
  cover: { bg: '#000', fg: '#fff', shape: 'dot' }, format: format as Book['format'], addedAt: 0,
});
const note = (id: string, bookId: string): Note => ({ id, bookId, kind: 'note', quote: 'q', page: 1, createdAt: 0 });
const mark = (id: string, bookId: string): Bookmark => ({ id, bookId, page: 1, createdAt: 0 });
const sess = (id: string, bookId: string): ReadingSession => ({ id, bookId, day: '2026-01-01', minutes: 5, pages: 3 });
const col = (id: string, bookIds: string[]): Collection => ({ id, name: id, bookIds, color: '#000', onColor: '#fff' });

test('id de livro de exemplo: b1 a b12; os reais (bk…) não entram', () => {
  for (const id of ['b1', 'b9', 'b10', 'b12']) assert.equal(isSampleBookId(id), true, id);
  for (const id of ['b0', 'b13', 'b100', 'bk1abc', 'book', 'B1', 'xb1']) assert.equal(isSampleBookId(id), false, id);
});

test('limpeza: tira os livros de exemplo e tudo que aponta para eles, e preserva o que é real', () => {
  const plan = planSamplePurge({
    books: [book('b1', 'sample'), book('b11', 'sample'), book('bk123')],
    notes: [note('n1', 'b1'), note('minha', 'bk123')],
    bookmarks: [mark('m1', 'b11'), mark('m2', 'bk123')],
    sessions: [sess('2026-01-01-b1', 'b1'), sess('2026-01-01-bk123-dev', 'bk123')],
    collections: [],
  });
  assert.deepEqual(plan.books, ['b1', 'b11']);
  assert.deepEqual(plan.notes, ['n1']);
  assert.deepEqual(plan.bookmarks, ['m1']);
  assert.deepEqual(plan.sessions, ['2026-01-01-b1']);
});

test('limpeza: sessões e notas órfãs de um exemplo já apagado também saem', () => {
  const plan = planSamplePurge({ books: [], notes: [note('n2', 'b11')], bookmarks: [], sessions: [sess('d-b9', 'b9')], collections: [] });
  assert.deepEqual(plan.notes, ['n2']);
  assert.deepEqual(plan.sessions, ['d-b9']);
});

test('limpeza: coleção de exemplo vazia some; com livro real dentro (ou da pessoa) só perde os de exemplo', () => {
  const plan = planSamplePurge({
    books: [book('bk123')],
    notes: [], bookmarks: [], sessions: [],
    collections: [col('c1', ['b1', 'b3']), col('c2', ['b6', 'bk123']), col('col_minha', ['b2', 'bk123']), col('col_limpa', ['bk123'])],
  });
  assert.deepEqual(plan.collectionsToDelete, ['c1']);
  assert.deepEqual(plan.collectionsToStrip, [{ id: 'c2', bookIds: ['bk123'] }, { id: 'col_minha', bookIds: ['bk123'] }]);
});

test('limpeza: sem nada de exemplo o plano é vazio (rodar de novo não faz nada)', () => {
  const plan = planSamplePurge({ books: [book('bk1')], notes: [note('x', 'bk1')], bookmarks: [], sessions: [], collections: [col('col1', ['bk1'])] });
  assert.equal(isEmptyPlan(plan), true);
});
