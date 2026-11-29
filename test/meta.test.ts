import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeBookMeta } from '../src/domain/meta';
import type { Book } from '../src/domain/types';

const base: Book = {
  id: 'b', title: 'Duna', author: 'FH', genre: 'Importados', pages: 0, read: 0, rating: 0, description: '',
  cover: { bg: '#000', fg: '#fff', shape: 'dot' }, format: 'epub', addedAt: 0,
};

test('meta: preenche só o que falta', () => {
  const { book, filled } = mergeBookMeta(base, { pages: 688, genre: 'Ficção científica', thumb: 'data:x' });
  assert.deepEqual(filled, ['páginas', 'gênero', 'capa']);
  assert.equal(book.pages, 688);
  assert.equal(book.genre, 'Ficção científica');
  assert.equal(book.thumb, 'data:x');
});

test('meta: não sobrescreve páginas, gênero nem capa que já existem', () => {
  const mine: Book = { ...base, pages: 500, genre: 'Clássicos', thumb: 'data:minha' };
  const { book, filled } = mergeBookMeta(mine, { pages: 688, genre: 'Outro', thumb: 'data:x' });
  assert.deepEqual(filled, []);
  assert.deepEqual(book, mine);
});
