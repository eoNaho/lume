import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv, rowsToBooks } from '../src/data/importCsv';

test('csv: aspas, vírgula e quebra de linha dentro do campo, BOM e CRLF', () => {
  const rows = parseCsv('﻿Title,Author\r\n"Olá, mundo","Ana ""A"" Souza"\r\n"Duas\nlinhas",X\r\n');
  assert.deepEqual(rows, [['Title', 'Author'], ['Olá, mundo', 'Ana "A" Souza'], ['Duas\nlinhas', 'X']]);
});

test('goodreads: estantes viram status, nota, páginas e data de leitura', () => {
  const rows = parseCsv(
    [
      'Book Id,Title,Author,My Rating,Number of Pages,Date Read,Date Added,Exclusive Shelf,Bookshelves',
      '1,Duna,Frank Herbert,5,688,2021/03/05,2021/01/01,read,"ficcao, read"',
      '2,Neuromancer,William Gibson,0,271,,2022/02/02,currently-reading,',
      '3,Sapiens,Yuval Harari,0,,,2023/05/05,to-read,',
      '4,,Sem Título,0,10,,,read,',
    ].join('\n'),
  );
  const { books, skipped } = rowsToBooks(rows, [], 1);
  assert.equal(books.length, 3);
  assert.equal(skipped, 1);
  const [duna, neuro, sapiens] = books;
  assert.equal(duna.read, 688);
  assert.equal(duna.rating, 5);
  assert.equal(duna.genre, 'ficcao');
  assert.equal(new Date(duna.finishedAt!).getFullYear(), 2021);
  assert.ok(neuro.read > 0 && neuro.read < neuro.pages && !neuro.finishedAt);
  assert.equal(sapiens.read, 0);
  assert.equal(sapiens.genre, 'Importados');
});

test('csv: repetidos (título + autor, sem acento) são pulados; sem coluna de título dá erro claro', () => {
  const rows = parseCsv('Título,Autor\nDuna,Frank Herbert\nDUNA,frank herbert');
  const r = rowsToBooks(rows, [{ title: 'Dúna', author: 'Frank Herbert' }]);
  assert.equal(r.books.length, 0);
  assert.equal(r.skipped, 2);
  assert.throws(() => rowsToBooks(parseCsv('a,b\n1,2'), []), /coluna de título/);
  assert.throws(() => rowsToBooks(parseCsv('Title'), []), /vazia/);
});
