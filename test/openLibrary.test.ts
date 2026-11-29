import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverUrl, parseSearch, searchUrl } from '../src/data/books/openLibrary';

test('open library: URL com título e autor codificados', () => {
  const u = new URL(searchUrl('Dom Casmurro', 'Machado de Assis'));
  assert.equal(u.hostname, 'openlibrary.org');
  assert.equal(u.searchParams.get('title'), 'Dom Casmurro');
  assert.equal(u.searchParams.get('author'), 'Machado de Assis');
  assert.equal(new URL(searchUrl('X', '')).searchParams.has('author'), false);
  assert.match(coverUrl(123), /\/b\/id\/123-M\.jpg/);
});

test('open library: escolhe o resultado do livro certo e ignora assuntos genéricos', () => {
  const json = {
    docs: [
      { title: 'Outro livro qualquer', cover_i: 1 },
      { title: 'Dom Casmurro', cover_i: 42, number_of_pages_median: 256, subject: ['Accessible book', 'Romance brasileiro', 'Fiction'], first_publish_year: 1899 },
    ],
  };
  assert.deepEqual(parseSearch(json, 'dom casmurro'), { pages: 256, genre: 'Romance brasileiro', coverId: 42, year: 1899 });
});

test('open library: sem correspondência ou sem nada útil, devolve null', () => {
  assert.equal(parseSearch({ docs: [{ title: 'Zzz', cover_i: 9 }] }, 'Duna'), null);
  assert.equal(parseSearch({ docs: [{ title: 'Duna' }] }, 'Duna'), null);
  assert.equal(parseSearch({}, 'Duna'), null);
  assert.equal(parseSearch(null, 'Duna'), null);
});
