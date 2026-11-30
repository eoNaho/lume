import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBackup, parseBackup } from '../src/data/backup';
import { matchesBookQuery, normalizeShelfFilter, shelfPredicate, SMART_SHELVES_COLLECTION } from '../src/domain/shelves';
import type { Book, ShelfFilter, SmartShelf } from '../src/domain/types';

const book: Book = {
  id: 'one', title: 'Ação no espaço', author: 'Ana', genre: 'Ficção', series: 'Órbita',
  tags: ['Edição especial'], read: 10, pages: 80, format: 'epub', rating: 4.5,
  cover: { bg: '', fg: '', shape: 'arch' }, description: '', addedAt: 10,
};

test('prateleira combina todos os filtros e ignora acento e caixa', () => {
  const filter = { genre: 'FICCAO', tag: 'edicao especial', series: 'ORBITA', status: 'reading', minRating: 4, format: 'epub' } as const;
  const match = shelfPredicate(filter);
  assert.equal(match(book), true);
  assert.equal(match({ ...book, genre: 'Aventura' }), false);
  assert.equal(match({ ...book, tags: ['Edição'] }), false);
  assert.equal(match({ ...book, series: undefined }), false);
  assert.equal(match({ ...book, format: 'pdf' }), false);
  assert.equal(match({ ...book, rating: 3 }), false);
  assert.equal(matchesBookQuery(book, 'EDICAO ESPECIAL'), true);
  assert.equal(matchesBookQuery(book, 'acao no espaco'), true);
  assert.equal(matchesBookQuery({ ...book, isbn: '9788535914849' }, '9788535914849'), true);
});

test('mudança de progresso altera a prateleira sem copiar o livro ou regravar o filtro', () => {
  const filter = { status: 'finished' } as const;
  const match = shelfPredicate(filter);
  assert.equal(match(book), false);
  assert.equal(match({ ...book, read: 80 }), true);
  assert.deepEqual(filter, { status: 'finished' });
});

test('backup da prateleira guarda seu filtro, sem guardar resultados', () => {
  const shelf: SmartShelf = { id: 'shelf-example', name: 'EPUBs', filter: { format: 'epub', minRating: 3 } };
  const collections = { [SMART_SHELVES_COLLECTION]: [shelf] };
  const backup = parseBackup(buildBackup(collections, 100), [SMART_SHELVES_COLLECTION]);
  assert.deepEqual(backup.collections, collections);
});

test('filtros antigos ou inválidos são normalizados sem derrubar Explorar', () => {
  assert.deepEqual(normalizeShelfFilter({ genre: '   Romance ', series: '  ', minRating: 8, format: 'exe' } as unknown as ShelfFilter), { genre: 'Romance' });
  assert.deepEqual(normalizeShelfFilter(undefined), {});
  assert.equal(shelfPredicate(undefined)(book), true);
});
