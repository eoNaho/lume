import assert from 'node:assert/strict';
import { test } from 'node:test';
import { achievements, goalStreak, pagesByDay, weeklyTotals, yearSummary } from '../src/modules/stats/calc';
import { daysAgo } from '../src/core/date';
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

test('sequência na meta: hoje sem meta ainda não quebra, ontem sem meta quebra', () => {
  const byDay = new Map([[daysAgo(1), 30], [daysAgo(2), 45], [daysAgo(3), 10], [daysAgo(4), 60]]);
  assert.equal(goalStreak(byDay, 30), 2);
  byDay.set(daysAgo(0), 31);
  assert.equal(goalStreak(byDay, 30), 3);
  assert.equal(goalStreak(new Map(), 30), 0);
});

test('totais por semana: janelas de 7 dias terminando hoje, ignorando o que está fora', () => {
  const sessions = [sess(daysAgo(0), 10, 5), sess(daysAgo(6), 20, 7), sess(daysAgo(7), 40, 9), sess(daysAgo(55), 5, 1), sess(daysAgo(56), 999, 999)];
  const w = weeklyTotals(sessions, 8);
  assert.equal(w.length, 8);
  assert.deepEqual([w[7].minutes, w[7].pages, w[7].current], [30, 12, true]);
  assert.deepEqual([w[6].minutes, w[6].pages], [40, 9]);
  assert.deepEqual([w[0].minutes, w[0].pages], [5, 1]);
  assert.equal(pagesByDay(sessions).get(daysAgo(0)), 5);
});

test('variação e CSV das sessões', async () => {
  const { pctChange, sessionsToCsv } = await import('../src/modules/stats/calc');
  assert.equal(pctChange(150, 100), 50);
  assert.equal(pctChange(50, 100), -50);
  assert.equal(pctChange(10, 0), null);
  const csv = sessionsToCsv(
    [sess('2025-02-02', 10, 3, 'b2'), sess('2025-02-01', 30, 9, 'b1')],
    [{ id: 'b1', title: 'Dom, Casmurro', author: 'Machado' }, { id: 'b2', title: 'Aspas "x"', author: 'Y' }],
  );
  assert.equal(csv, 'day,title,author,minutes,pages\n2025-02-01,"Dom, Casmurro",Machado,30,9\n2025-02-02,"Aspas ""x""",Y,10,3\n');
});
