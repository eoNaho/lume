import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_AUTO_COLLECTION_RULES,
  deriveAutoCollections,
  normalizeAutoCollectionRules,
  parseAutoCollectionId,
} from '../src/domain/autoCollections';
import type { Book } from '../src/domain/types';

const book = (partial: Partial<Book> & Pick<Book, 'id' | 'title'>): Book => ({
  author: '',
  genre: '',
  read: 0,
  pages: 10,
  format: 'epub',
  rating: 0,
  cover: { bg: '', fg: '', shape: 'arch' },
  description: '',
  addedAt: 1,
  ...partial,
});

test('agrupa série, gênero, autor e tags sem gravar ids; ignora acento', () => {
  const a = book({ id: 'a', title: 'Duna', author: 'Frank Herbert', genre: 'Ficção', series: 'Duna', tags: ['Clássico'] });
  const b = book({ id: 'b', title: 'Messias', author: 'Frank Herbert', genre: 'Ficcao', series: 'duna', tags: ['classico', 'Sci-fi'] });
  const groups = deriveAutoCollections([a, b]);
  const series = groups.find((g) => g.kind === 'series');
  const genre = groups.find((g) => g.kind === 'genre');
  const author = groups.find((g) => g.kind === 'author');
  const classic = groups.find((g) => g.kind === 'tag' && g.key === 'classico');
  const scifi = groups.find((g) => g.kind === 'tag' && g.key === 'sci-fi');
  assert.deepEqual(series?.bookIds, ['a', 'b']);
  assert.equal(series?.name, 'Duna');
  assert.deepEqual(genre?.bookIds, ['a', 'b']);
  assert.deepEqual(author?.bookIds, ['a', 'b']);
  assert.deepEqual(classic?.bookIds, ['a', 'b']);
  assert.deepEqual(scifi?.bookIds, ['b']);
  assert.equal(groups.some((g) => g.kind === 'format'), false);
});

test('formato, idioma e ano só entram com a regra ligada; pt-BR vira pt', () => {
  const a = book({ id: 'a', title: 'Um', format: 'pdf', language: 'pt-BR', year: 1965 });
  const b = book({ id: 'b', title: 'Dois', format: 'audio', language: 'Português', year: 1965 });
  const groups = deriveAutoCollections([a, b], { ...DEFAULT_AUTO_COLLECTION_RULES, format: true, language: true, year: true, genre: false, author: false, tag: false, series: false });
  assert.equal(groups.find((g) => g.id === 'auto:format:pdf')?.bookIds.length, 1);
  assert.equal(groups.find((g) => g.id === 'auto:format:audio')?.bookIds.length, 1);
  assert.deepEqual(groups.find((g) => g.kind === 'language')?.bookIds, ['a', 'b']);
  assert.equal(groups.find((g) => g.kind === 'language')?.key, 'pt');
  assert.deepEqual(groups.find((g) => g.kind === 'year')?.bookIds, ['a', 'b']);
});

test('regras incompletas ou inválidas caem no padrão; o id da coleção se lê de volta', () => {
  assert.equal(normalizeAutoCollectionRules({ genre: false, extra: true }).genre, false);
  assert.equal(normalizeAutoCollectionRules({ genre: false }).series, true);
  assert.equal(normalizeAutoCollectionRules(undefined).tag, true);
  assert.deepEqual(parseAutoCollectionId('auto:tag:edicao especial'), { kind: 'tag', key: 'edicao especial' });
  assert.equal(parseAutoCollectionId('col_1'), undefined);
});

test('livro sem metadados não inventa grupo; um livro sozinho ainda forma série', () => {
  const lone = book({ id: 'x', title: 'Avulso', series: 'Só eu' });
  const empty = book({ id: 'y', title: 'Vazio' });
  const groups = deriveAutoCollections([lone, empty], { series: true, genre: false, author: false, tag: false, format: false, language: false, year: false });
  assert.deepEqual(groups.map((g) => g.bookIds), [['x']]);
});

test('autores com iniciais e nome invertido equivalentes ficam na mesma coleção', () => {
  const authors = ['J. K. Rowling', 'J.K. Rowling', 'Rowling, J K', 'J.K. Rowling [Rowling, J.K.]', 'J.R.R. Tolkien [Tolkien, J.R.R.]'];
  const books = authors.map((author, i) => book({ id: String(i), title: String(i), author }));
  const groups = deriveAutoCollections(books).filter((g) => g.kind === 'author');
  assert.deepEqual(groups.map((g) => [g.name, g.bookIds]), [
    ['J. K. Rowling', ['0', '1', '2', '3']],
    ['J.R.R. Tolkien', ['4']],
  ]);
  assert.equal(books[3].author, authors[3]);
});

test('autores diferentes e qualificadores diferentes não se misturam', () => {
  const books = [
    book({ id: '1', title: 'Um', author: 'J. K. Rowling' }),
    book({ id: '2', title: 'Dois', author: 'J. R. Rowling' }),
    book({ id: '3', title: 'Três', author: 'J. K. Rowling [Editora]' }),
  ];
  assert.equal(deriveAutoCollections(books).filter((g) => g.kind === 'author').length, 3);
});
