import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickNext, wantToRead } from '../src/domain/queue';
import type { Book } from '../src/domain/types';

const book = (id: string, over: Partial<Book> = {}): Book => ({
  id, title: id, author: 'a', genre: 'g', pages: 100, read: 0, rating: 0, description: '',
  cover: { bg: '#000', fg: '#fff', shape: 'dot' }, format: 'epub', addedAt: 0, ...over,
});

test('a fila só tem livros marcados e não começados, na ordem em que entraram', () => {
  const list = wantToRead([
    book('c', { queuedAt: 30 }),
    book('a', { queuedAt: 10 }),
    book('b'), // não marcado
    book('d', { queuedAt: 20, read: 5 }), // já começou
    book('e', { queuedAt: 25, read: 100 }), // já terminou
    book('f', { queuedAt: 20 }),
  ]);
  assert.deepEqual(list.map((b) => b.id), ['a', 'f', 'c']);
});

test('queuedAt 0 ainda conta como marcado', () => {
  assert.equal(wantToRead([book('z', { queuedAt: 0 })]).length, 1);
});

test('sorteio fica dentro da fila e não quebra com fila vazia', () => {
  const q = [book('a'), book('b'), book('c')];
  assert.equal(pickNext(q, () => 0)?.id, 'a');
  assert.equal(pickNext(q, () => 0.5)?.id, 'b');
  assert.equal(pickNext(q, () => 0.999999)?.id, 'c');
  assert.equal(pickNext([], () => 0.3), undefined);
});
