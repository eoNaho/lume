import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findIsbnDuplicate } from '../src/data/books/duplicates';
import { isbn10Of, normalizeIsbn } from '../src/data/books/isbn';
import { isbnEditionUrl, parseIsbnEdition } from '../src/data/books/openLibrary';

test('normaliza ISBN-13 e transforma ISBN-10, inclusive com X', () => {
  assert.equal(normalizeIsbn(' ISBN-13: 978-0-14-032872-1 '), '9780140328721');
  assert.equal(normalizeIsbn('ISBN 0-14-032872-6'), '9780140328721');
  assert.equal(normalizeIsbn('ISBN-10: 0-8044-2957-x'), '9780804429573');
  assert.equal(isbn10Of('9780804429573'), '080442957X');
  assert.equal(normalizeIsbn('979-10-90636-07-1'), '9791090636071');
  assert.equal(isbn10Of('9791090636071'), null);
});

test('recusa dígito incorreto, código de produto e caracteres que não são separadores', () => {
  for (const bad of ['9780140328720', '0140328727', '4006381333931', 'ISBN 978.0140328721', 'x', '']) {
    assert.equal(normalizeIsbn(bad), null, bad);
  }
  assert.throws(() => isbnEditionUrl('4006381333931'));
});

test('Open Library usa a edição pelo ISBN em vez de aceitar outro resultado pelo título', () => {
  const url = new URL(isbnEditionUrl('0140328726'));
  assert.equal(url.hostname, 'openlibrary.org');
  assert.equal(url.searchParams.get('bibkeys'), 'ISBN:9780140328721,ISBN:0140328726');
  assert.equal(url.searchParams.get('jscmd'), 'data');
  const payload = {
    'ISBN:0140328726': {
      title: ' Fantastic Mr Fox ', authors: [{ name: 'Roald Dahl' }, null], number_of_pages: 96,
      subjects: [{ name: 'Fiction' }, { name: 'Juvenile literature' }],
    },
    'ISBN:9780804429573': { title: 'Outro resultado' },
  };
  assert.deepEqual(parseIsbnEdition(payload, '9780140328721'), {
    isbn: '9780140328721', title: 'Fantastic Mr Fox', author: 'Roald Dahl', pages: 96, genre: 'Juvenile literature',
  });
  assert.equal(parseIsbnEdition(payload, '9791090636071'), null);
  assert.equal(parseIsbnEdition({ 'ISBN:9780140328721': { title: 13 } }, '9780140328721'), null);
});

test('duplicidade prefere ISBN e só compara título e autor para registros anteriores', () => {
  const old = { id: 'old', title: 'Ação e reação', author: 'João Lopes' };
  const edition = { id: 'known', title: 'Fantastic Mr Fox', author: 'Roald Dahl', isbn: '0140328726' };
  assert.equal(findIsbnDuplicate([old, edition], { isbn: '9780140328721' })?.id, 'known');
  assert.equal(findIsbnDuplicate([old, edition], { isbn: '9780804429573', title: 'ACAO E REACAO', author: 'JOAO LOPES' })?.id, 'old');
  assert.equal(findIsbnDuplicate([edition], { isbn: '9780804429573', title: edition.title, author: edition.author }), undefined);
});
