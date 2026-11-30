import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { importLibraryCsv, parseCsv, rowsToBooks, type CsvSource } from '../src/data/importCsv';
import { progressOf, statusOf } from '../src/domain/types';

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

const fixture = (source: CsvSource) => readFileSync(new URL(`./fixtures/${source}-library.csv`, import.meta.url), 'utf8');

test('Calibre: importa a série, sua ordem, tags, nota, formato e descrição', () => {
  const { books: [book], skipped } = importLibraryCsv('calibre', fixture('calibre'), []);
  assert.equal(skipped, 0);
  assert.equal(book.author, 'Ana Nunes');
  assert.equal(book.isbn, '9780441013593');
  assert.equal(book.series, 'Cidades');
  assert.equal(book.seriesIndex, 2.5);
  assert.deepEqual(book.tags, ['ficção', 'cidades']);
  assert.equal(book.format, 'pdf');
  assert.equal(book.rating, 4.5);
  assert.equal(book.description, 'Viagem & memória.');
  assert.equal(book.addedAt, new Date(2024, 1, 29).getTime());
  assert.equal(book.uri, undefined);
});

test('StoryGraph: preserva leitura concluída sem páginas, resenha com quebra de linha e fila', () => {
  const { books: [finished, queued, abandoned] } = importLibraryCsv('storygraph', fixture('storygraph'), []);
  assert.equal(finished.pages, 0);
  assert.equal(statusOf(finished), 'finished');
  assert.equal(progressOf(finished), 1);
  assert.equal(finished.finishedAt, new Date(2024, 1, 15).getTime());
  assert.equal(finished.rating, 4.25);
  assert.equal(finished.review, 'Primeira linha.\nSegunda linha, com vírgula.');
  assert.deepEqual(finished.tags, ['aventura', 'favoritos']);
  assert.equal(queued.isbn, undefined);
  assert.equal(queued.queuedAt, new Date(2024, 1, 9).getTime());
  assert.equal(abandoned.finishedAt, undefined);
  assert.equal(abandoned.queuedAt, undefined);
});

test('Hardcover: usa ISBN, datas, resenha, páginas e estado de leitura', () => {
  const { books: [finished, reading, queued] } = importLibraryCsv('hardcover', fixture('hardcover'), []);
  assert.equal(finished.isbn, '9780743273565');
  assert.equal(finished.read, 250);
  assert.equal(finished.finishedAt, new Date(2024, 1, 15).getTime());
  assert.equal(finished.review, 'Ótima leitura.');
  assert.equal(statusOf(reading), 'reading');
  assert.equal(statusOf(queued), 'unread');
  assert.equal(queued.queuedAt, new Date(2024, 0, 2).getTime());
});

test('CSV: canonicaliza o ISBN na comparação e mantém edições com ISBNs distintos', () => {
  const csv = 'Title,Author,ISBN13,ISBN\nOutra grafia,A,inválido,0441013597\nO Livro,A,9780451524935,\nO Livro,A,,\n';
  const { books, skipped } = importLibraryCsv('goodreads', csv, [{ title: 'O Livro', author: 'A', isbn: '9780441013593' }]);
  assert.equal(skipped, 2);
  assert.deepEqual(books.map(({ isbn }) => isbn), ['9780451524935']);
});
