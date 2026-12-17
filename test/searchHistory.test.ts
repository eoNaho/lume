import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHistory, pushHistory } from '../src/modules/search/history';

test('histórico: a busca nova vai para o início, sem repetir e sem passar do limite', () => {
  assert.deepEqual(pushHistory(['b', 'aa', 'cc'].filter((x) => x.length > 1), 'Aa'), ['Aa', 'cc']);
  assert.deepEqual(pushHistory(['um', 'dois', 'tres'], '  quatro   cinco ', 3), ['quatro cinco', 'um', 'dois']);
  assert.deepEqual(pushHistory(['um'], 'x'), ['um']);
});

test('histórico: texto estragado no disco vira lista vazia ou só as entradas válidas', () => {
  assert.deepEqual(parseHistory('não é json'), []);
  assert.deepEqual(parseHistory('{"a":1}'), []);
  assert.deepEqual(parseHistory('["ok", 3, "x", "bom"]'), ['ok', 'bom']);
  assert.deepEqual(parseHistory(null), []);
});
