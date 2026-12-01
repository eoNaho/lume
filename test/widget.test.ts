import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readingSummary } from '../src/modules/home-widget/model';
import type { Book, ReadingSession } from '../src/domain/types';

test('widget usa o livro em leitura mais recente e soma as sessões de hoje', () => {
  const books = [
    { id: 'old', pages: 100, read: 20, lastReadAt: 1 },
    { id: 'current', pages: 100, read: 40, lastReadAt: 3 },
    { id: 'done', pages: 100, read: 100, lastReadAt: 4 },
  ] as Book[];
  const sessions = [{ day: '2026-12-01', minutes: 10 }, { day: '2026-12-01', minutes: 7 }, { day: '2026-11-30', minutes: 60 }] as ReadingSession[];
  const result = readingSummary(books, sessions, '2026-12-01');
  assert.equal(result.book?.id, 'current');
  assert.equal(result.minutes, 17);
  assert.equal(readingSummary([], sessions, '2026-12-02').book, undefined);
  assert.equal(readingSummary([], sessions, '2026-12-02').minutes, 0);
});
