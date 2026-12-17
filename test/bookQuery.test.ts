import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookQueryPredicate, parseBookQuery } from '../src/domain/bookQuery';
import type { Book } from '../src/domain/types';

const base: Book = {
  id: 'b', title: 'Dom Casmurro', author: 'Machado de Assis', genre: 'Clássicos', pages: 100, read: 0, rating: 0,
  description: '', cover: { bg: '', fg: '', shape: 'arch' }, format: 'epub', addedAt: 1,
};
const audio: Book = { ...base, id: 'a', format: 'audio', narrator: 'Ana Lima', series: 'Romances', seriesIndex: 2, year: 1899, language: 'por', read: 100 };
const comic: Book = { ...base, id: 'c', title: 'Saga Espacial', author: 'Bia Souza', format: 'cbz', tags: ['Ficção científica'], year: 2015, language: 'en-US' };
const all = [base, audio, comic];
const ids = (q: string) => all.filter(bookQueryPredicate(q)).map((b) => b.id);

test('separa campos do texto livre; aspas, negação e campo desconhecido', () => {
  assert.deepEqual(parseBookQuery('autor:machado dom "narrador:Ana Lima"'), { text: 'dom narrador:Ana Lima', filters: [{ field: 'author', value: 'machado', negate: false }] });
  assert.deepEqual(parseBookQuery('narrador:"Ana Lima" -formato:pdf casmurro').filters, [
    { field: 'narrator', value: 'Ana Lima', negate: false },
    { field: 'format', value: 'pdf', negate: true },
  ]);
  // "Duna:" não é campo; "autor:" sem valor também fica no texto
  assert.deepEqual(parseBookQuery('Duna: a saga'), { text: 'Duna: a saga', filters: [] });
  assert.deepEqual(parseBookQuery('autor:').filters, []);
});

test('campos com acento, caixa e nomes em pt/en/es', () => {
  assert.deepEqual(ids('AUTOR:machado'), ['b', 'a']);
  assert.deepEqual(ids('author:machado narrador:ana'), ['a']);
  assert.deepEqual(ids('série:romances'), ['a']);
  assert.deepEqual(ids('gênero:classicos'), ['b', 'a', 'c']);
  assert.deepEqual(ids('tag:ficcao'), ['c']);
  assert.deepEqual(ids('titulo:saga'), ['c']);
});

test('formato por apelido, status, idioma e ano (exato, faixa e comparação)', () => {
  assert.deepEqual(ids('formato:audiolivro'), ['a']);
  assert.deepEqual(ids('tipo:hq'), ['c']);
  assert.deepEqual(ids('-formato:audio'), ['b', 'c']);
  assert.deepEqual(ids('status:lido'), ['a']);
  assert.deepEqual(ids('status:nao-lido'), ['b', 'c']);
  assert.deepEqual(ids('idioma:pt'), ['a']);
  assert.deepEqual(ids('idioma:inglês'), ['c']);
  assert.deepEqual(ids('ano:1899'), ['a']);
  assert.deepEqual(ids('ano:1800-1900'), ['a']);
  assert.deepEqual(ids('ano:>2000'), ['c']);
  assert.deepEqual(ids('ano:..2020'), ['a', 'c']);
});

test('texto livre também acha pelo narrador; campo e texto se combinam', () => {
  assert.deepEqual(ids('ana lima'), ['a']);
  assert.deepEqual(ids('casmurro formato:epub'), ['b']);
  assert.deepEqual(ids(''), ['b', 'a', 'c']);
});

test('melhor correspondência: título igual > começa com > palavra > contém > autor', async () => {
  const { bookScore } = await import('../src/domain/bookQuery');
  const b = (title: string, author = 'X') => ({ title, author });
  assert.equal(bookScore(b('Dom Casmurro'), 'dom casmurro'), 5);
  assert.equal(bookScore(b('Dom Casmurro'), 'dom'), 4);
  assert.equal(bookScore(b('O Dom da Vida'), 'dom'), 3);
  assert.equal(bookScore(b('Freedom'), 'dom'), 2);
  assert.equal(bookScore(b('Outro', 'Dom Pedro'), 'dom'), 1);
  assert.equal(bookScore(b('Nada'), 'dom'), 0);
  assert.equal(bookScore(b('Dom'), 'autor:x'), 0);
});
