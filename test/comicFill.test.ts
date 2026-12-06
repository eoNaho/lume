import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fillComicMetadata } from '../src/data/books/comicFill';
import type { Book } from '../src/domain/types';

const base = (over: Partial<Book> = {}): Book => ({
  id: 'bk1',
  title: 'Meu Quadrinho',
  author: '',
  genre: 'Importados',
  pages: 0,
  read: 0,
  rating: 0,
  description: '',
  cover: { bg: '#1E2633', fg: '#C8372D', shape: 'arch' },
  format: 'cbz',
  uri: 'Meu_Quadrinho.cbr',
  addedAt: 1,
  ...over,
});

test('completa o que o ComicInfo traz sem apagar edição da pessoa', () => {
  const patch = fillComicMetadata(base(), {
    title: 'Saga #1',
    author: 'Brian K. Vaughan',
    pages: 32,
    thumb: 'data:image/jpeg;base64,x',
    series: 'Saga',
    seriesIndex: 1,
    description: 'Uma família em fuga.',
    genre: 'Ficção científica',
    tags: ['espaco', 'familia'],
    comic: { rtl: true, doublePages: [1] },
  });
  assert.deepEqual(patch, {
    title: 'Saga #1',
    author: 'Brian K. Vaughan',
    pages: 32,
    thumb: 'data:image/jpeg;base64,x',
    description: 'Uma família em fuga.',
    tags: ['espaco', 'familia'],
    comic: { rtl: true, doublePages: [1] },
    genre: 'Ficção científica',
    series: 'Saga',
    seriesIndex: 1,
  });
});

test('título só é trocado quando ainda é o palpite do nome do arquivo', () => {
  assert.deepEqual(fillComicMetadata(base({ title: 'Nome escolhido', uri: 'Saga 1.cbr' }), { title: 'Saga #1' }), {});
  assert.deepEqual(fillComicMetadata(base({ title: '', uri: 'Saga 1.cbr' }), { title: 'Saga #1' }), { title: 'Saga #1' });
});

test('não sobrescreve autor, capa, série, tags ou descrição já preenchidos', () => {
  const book = base({
    title: 'Nome escolhido',
    author: 'Ana',
    thumb: 'capa-da-pessoa',
    series: 'Minha série',
    seriesIndex: 2,
    tags: ['meu'],
    description: 'minha sinopse',
    comic: { rtl: true },
    genre: 'Mangá',
  });
  assert.deepEqual(fillComicMetadata(book, {
    title: 'Outro',
    author: 'Outro autor',
    thumb: 'outra',
    series: 'Outra série',
    seriesIndex: 9,
    tags: ['outra'],
    description: 'outra',
    comic: { doublePages: [3] },
    genre: 'Aventura',
  }), {});
});

test('número entra quando a série é a mesma e ainda não tem posição', () => {
  assert.deepEqual(fillComicMetadata(base({ series: 'Saga' }), { series: 'Saga', seriesIndex: 3 }), { seriesIndex: 3 });
  assert.deepEqual(fillComicMetadata(base({ series: 'Saga', seriesIndex: 1 }), { series: 'Saga', seriesIndex: 3 }), {});
});

test('genéro padrão é trocado, mas o que a pessoa escolheu fica', () => {
  assert.deepEqual(fillComicMetadata(base(), { genre: 'Mangá' }), { genre: 'Mangá' });
  assert.deepEqual(fillComicMetadata(base({ genre: 'Aventura' }), { genre: 'Mangá' }), {});
});

test('descrição respeita o teto de 4000 caracteres e nomes vazios são ignorados', () => {
  const patch = fillComicMetadata(base(), { description: 'x'.repeat(4200), author: '   ', tags: [] });
  assert.equal(patch.description?.length, 4000);
  assert.equal(patch.author, undefined);
  assert.equal(patch.tags, undefined);
});
