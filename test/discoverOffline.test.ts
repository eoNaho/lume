import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOfflineFeedCache } from '../src/data/discover/offlineCache';
import type { RecommendedBook } from '../src/data/discover/types';

test('cache preserva consultas simultâneas, remove credenciais e permite leitura expirada offline', async () => {
  let stored: string | null = null;
  let time = 1000;
  const cache = createOfflineFeedCache({
    async getMeta() { return stored; },
    async setMeta(_key, value) { await new Promise((resolve) => setTimeout(resolve, 1)); stored = value; },
  }, 100, () => time);
  const book: RecommendedBook = { id: 'a', source: 'openlibrary', title: 'Livro', author: 'Autora', genre: '', genreId: '', reason: '', score: 1, coverHeaders: { Authorization: 'segredo' } };
  await Promise.all([cache.write('primeiro', [book]), cache.write('segundo', [{ ...book, id: 'b' }])]);
  assert.equal((await cache.read('primeiro', true))[0].id, 'a');
  assert.equal((await cache.read('segundo', true))[0].id, 'b');
  assert.doesNotMatch(stored!, /segredo/);
  time += 101;
  assert.deepEqual(await cache.read('primeiro', true), []);
  assert.equal((await cache.read('primeiro'))[0].id, 'a');
  await cache.write('privado', [{ ...book, source: 'server' }]);
  assert.deepEqual(await cache.read('privado'), []);
});
