import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base64Chunks, bytesToBase64 } from '../src/data/books/base64';

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);

test('pedaços emendados dão o mesmo base64 do arquivo inteiro, em todos os restos', async () => {
  for (const n of [0, 1, 2, 3, 4, 5, 299, 300, 301, 1000]) {
    const parts = await base64Chunks(bytes(n), { chunkBytes: 30 });
    assert.equal(parts!.join(''), bytesToBase64(bytes(n)), `n=${n}`);
    assert.equal(parts!.join(''), Buffer.from(bytes(n)).toString('base64'), `n=${n}`);
  }
});

test('cede a vez entre pedaços (e não depois do último)', async () => {
  let yields = 0;
  const parts = await base64Chunks(bytes(100), { chunkBytes: 30, yieldFn: async () => void yields++ });
  assert.equal(parts!.length, 4);
  assert.equal(yields, 3);
});

test('pode ser cancelado no meio', async () => {
  let n = 0;
  const parts = await base64Chunks(bytes(100), { chunkBytes: 30, isCancelled: () => n++ >= 2 });
  assert.equal(parts, null);
});

test('recusa pedaço que não é múltiplo de 3', async () => {
  await assert.rejects(base64Chunks(bytes(10), { chunkBytes: 10 }), /múltiplo de 3/);
});
