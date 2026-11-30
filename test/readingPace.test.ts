import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readingPace } from '../src/modules/reader/pace';

test('ritmo pondera o tempo ativo do próprio livro e espera uma amostra mínima', () => {
  const short = { bookId: 'epub', pages: 2, minutes: 1 };
  assert.equal(readingPace([short], 'epub'), undefined);
  assert.equal(readingPace([
    short,
    { bookId: 'epub', pages: 4, minutes: 3 },
    { bookId: 'epub', pages: 0, minutes: 20 },
    { bookId: 'outro', pages: 100, minutes: 1 },
  ], 'epub'), 1.5);
});
