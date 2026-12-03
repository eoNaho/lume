import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { partialMd5OfBuffer } from '../src/kosync/partialMd5.js';

const md5 = (b: Buffer) => createHash('md5').update(b).digest('hex');
const data = (n: number) => Buffer.from(Array.from({ length: n }, (_, i) => (i * 31 + 7) & 255));

test('arquivo pequeno: só o primeiro 1 KB (ou menos) entra', () => {
  assert.equal(partialMd5OfBuffer(data(500)), md5(data(500)));
  assert.equal(partialMd5OfBuffer(data(1024)), md5(data(1024)));
});

test('lê nas posições 0, 1 KB, 4 KB, 16 KB… e para no fim do arquivo', () => {
  const buf = data(20_000);
  const expected = md5(Buffer.concat([buf.subarray(0, 1024), buf.subarray(1024, 2048), buf.subarray(4096, 5120), buf.subarray(16384, 17408)]));
  assert.equal(partialMd5OfBuffer(buf), expected);
});

test('pedaço final menor que 1 KB também entra', () => {
  const buf = data(4500);
  const expected = md5(Buffer.concat([buf.subarray(0, 1024), buf.subarray(1024, 2048), buf.subarray(4096, 4500)]));
  assert.equal(partialMd5OfBuffer(buf), expected);
});

test('arquivo vazio dá o MD5 de nada', () => {
  assert.equal(partialMd5OfBuffer(Buffer.alloc(0)), md5(Buffer.alloc(0)));
});
