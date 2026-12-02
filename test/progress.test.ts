import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishedAtFor, mergeProgress, withProgress } from '../src/domain/progress';
import type { Book } from '../src/domain/types';

const book = (over: Partial<Book> = {}): Book => ({
  id: 'b1', title: 'Livro', author: 'a', genre: 'g', pages: 100, read: 10, rating: 0, description: '',
  cover: { bg: '#000', fg: '#fff', shape: 'dot' }, format: 'epub', addedAt: 0, lastReadAt: 1000, ...over,
});

test('progresso mais novo que o livro vence', () => {
  const b = withProgress(book(), { id: 'b1', read: 42, lastReadAt: 2000 });
  assert.equal(b.read, 42);
  assert.equal(b.lastReadAt, 2000);
  assert.equal(b.title, 'Livro');
});

test('livro mais novo (aparelho com versão antiga) vence o progresso', () => {
  const original = book({ read: 70, lastReadAt: 5000 });
  assert.equal(withProgress(original, { id: 'b1', read: 42, lastReadAt: 2000 }), original);
});

test('sem progresso, o mesmo objeto volta (nada é recriado)', () => {
  const original = book();
  assert.equal(withProgress(original, undefined), original);
  const list = [original, book({ id: 'b2' })];
  assert.equal(mergeProgress(list, []), list);
  assert.equal(mergeProgress(list, [{ id: 'outro', read: 1, lastReadAt: 9999 }]), list);
});

test('mesclagem troca só os livros com progresso novo', () => {
  const a = book({ id: 'a' });
  const b = book({ id: 'b' });
  const out = mergeProgress([a, b], [{ id: 'b', read: 50, lastReadAt: 3000 }]);
  assert.equal(out[0], a);
  assert.equal(out[1].read, 50);
});

test('página além do total é limitada; total desconhecido não limita', () => {
  assert.equal(withProgress(book({ pages: 100 }), { id: 'b1', read: 150, lastReadAt: 2000 }).read, 100);
  assert.equal(withProgress(book({ pages: 0 }), { id: 'b1', read: 150, lastReadAt: 2000 }).read, 150);
  assert.equal(withProgress(book(), { id: 'b1', read: -5, lastReadAt: 2000 }).read, 0);
});

test('livro sem lastReadAt aceita o progresso', () => {
  assert.equal(withProgress(book({ lastReadAt: undefined }), { id: 'b1', read: 5, lastReadAt: 1 }).read, 5);
});

test('data de término: chega ao fim, mantém a original, desfaz ao voltar', () => {
  assert.equal(finishedAtFor({ pages: 100 }, 100, 777), 777);
  assert.equal(finishedAtFor({ pages: 100, finishedAt: 500 }, 100, 777), 500);
  assert.equal(finishedAtFor({ pages: 100, finishedAt: 500 }, 99, 777), undefined);
  assert.equal(finishedAtFor({ pages: 0 }, 0, 777), undefined);
});
