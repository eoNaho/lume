import assert from 'node:assert/strict';
import { test } from 'node:test';
import { achievements, yearSummary } from '../src/modules/stats/calc';
import type { Book, ReadingSession } from '../src/domain/types';

const book = (id: string, genre: string, finishedAt?: number, read = 0): Book => ({
  id, title: id, author: 'a', genre, pages: 100, read, rating: 0, description: '',
  cover: { bg: '#000', fg: '#fff', shape: 'dot' }, format: 'epub', addedAt: 0, finishedAt,
});
const sess = (day: string, minutes: number, pages = 0, bookId = 'b'): ReadingSession => ({ id: `${day}-${bookId}`, bookId, day, minutes, pages });

test('resumo do ano: soma só o ano pedido e acha melhor mês, melhor dia e gênero', () => {
  const books = [
    book('a', 'Ficção', new Date(2025, 2, 10).getTime(), 100),
    book('b', 'Ficção', new Date(2025, 5, 1).getTime(), 100),
    book('c', 'Ensaio', new Date(2025, 6, 1).getTime(), 100),
    book('d', 'Ensaio', new Date(2024, 6, 1).getTime(), 100),
  ];
  const sessions = [sess('2025-03-01', 30, 10), sess('2025-03-02', 50, 20), sess('2025-06-01', 40, 5), sess('2024-12-31', 999, 999)];
  const s = yearSummary(books, sessions, 2025);
  assert.equal(s.booksFinished, 3);
  assert.equal(s.minutes, 120);
  assert.equal(s.pages, 35);
  assert.equal(s.days, 3);
  assert.equal(s.topGenre, 'Ficção');
  assert.equal(s.bestMonth, 2); // março
  assert.deepEqual(s.bestDay, { day: '2025-03-02', minutes: 50 });
});

test('resumo do ano sem leitura não inventa mês nem dia', () => {
  const s = yearSummary([], [], 2025);
  assert.equal(s.bestMonth, null);
  assert.equal(s.bestDay, null);
  assert.equal(s.topGenre, null);
});

test('conquistas: progresso parcial e concluídas', () => {
  const books = [book('a', 'x', 1, 100), book('b', 'x', 1, 100)];
  const sessions = [sess('2025-01-01', 60), sess('2025-01-02', 60)];
  const list = Object.fromEntries(achievements(books, sessions).map((a) => [a.id, a]));
  assert.equal(list.first.done, true);
  assert.equal(list.five.done, false);
  assert.equal(list.five.progress, 0.4);
  assert.equal(list.hours10.progress, 0.2);
  assert.equal(list.streak7.progress, 2 / 7);
});
