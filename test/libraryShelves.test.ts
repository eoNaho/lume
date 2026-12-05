import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryGenreShelves } from '../src/domain/libraryShelves';
import type { Book } from '../src/domain/types';

const book = (partial: Partial<Book> & Pick<Book, 'id' | 'title'>): Book => ({
  author: '',
  genre: 'Importados',
  read: 0,
  pages: 10,
  format: 'epub',
  rating: 0,
  cover: { bg: '', fg: '', shape: 'arch' },
  description: '',
  addedAt: 1,
  ...partial,
});

const labels = (shelves: ReturnType<typeof libraryGenreShelves>) => shelves.map(([label, list]) => [label, list.map((b) => b.id)]);

test('Importados com títulos parecidos vira prateleira da série, e o avulso fica', () => {
  const books = [
    book({ id: '1', title: 'Harry Potter e a Pedra Filosofal', author: 'J. K. Rowling' }),
    book({ id: '2', title: 'Harry Potter e a Câmara Secreta', author: 'J. K. Rowling' }),
    book({ id: '3', title: 'Dom Casmurro', author: 'Machado de Assis' }),
    book({ id: '4', title: 'Harry Potter e o Prisioneiro de Azkaban', author: 'J. K. Rowling' }),
  ];
  assert.deepEqual(labels(libraryGenreShelves(books)), [
    ['Harry Potter', ['1', '2', '4']],
    ['Importados', ['3']],
  ]);
});

test('gênero preenchido não se parte, mesmo com o mesmo começo de título', () => {
  const books = [
    book({ id: '1', title: 'Harry Potter e a Pedra Filosofal', author: 'J. K. Rowling', genre: 'Fantasia' }),
    book({ id: '2', title: 'Harry Potter e a Câmara Secreta', author: 'J. K. Rowling', genre: 'Fantasia' }),
  ];
  assert.deepEqual(labels(libraryGenreShelves(books)), [
    ['Fantasia', ['1', '2']],
  ]);
});

test('série gravada no livro junta o volume que só tem o título parecido', () => {
  const books = [
    book({ id: '1', title: 'Duna', author: 'Frank Herbert', series: 'Duna', seriesIndex: 1 }),
    book({ id: '2', title: 'Duna: Messias', author: 'Frank Herbert' }),
  ];
  const shelves = libraryGenreShelves(books);
  assert.deepEqual(labels(shelves), [['Duna', ['1', '2']]]);
});

test('mesmo autor sem título em comum vira prateleira do autor', () => {
  const books = [
    book({ id: '1', title: '1984', author: 'George Orwell' }),
    book({ id: '2', title: 'A Revolução dos Bichos', author: 'George Orwell' }),
    book({ id: '3', title: 'A Metamorfose', author: 'Franz Kafka' }),
  ];
  assert.deepEqual(labels(libraryGenreShelves(books)), [
    ['George Orwell', ['1', '2']],
    ['Importados', ['3']],
  ]);
});

test('agrupa livros da mesma série com variações de autor e de caixa', () => {
  const books = [
    book({ id: '1', title: 'Harry Potter e a Pedra Filosofal', author: 'J. K. Rowling' }),
    book({ id: '2', title: 'Harry potter e a Câmara Secreta', author: 'J.K. Rowling' }),
    book({ id: '3', title: 'Harry Potter e o Prisioneiro de Azkaban', author: 'Rowling, J K' }),
    book({ id: '4', title: 'Harry Potter e o Cálice de Fogo', author: 'J.K. Rowling [Rowling, J.K.]' }),
  ];
  assert.deepEqual(labels(libraryGenreShelves(books)), [['Harry Potter', ['1', '2', '3', '4']]]);
});
