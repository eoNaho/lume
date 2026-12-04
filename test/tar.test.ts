import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TarFile, looksLikeTar } from '../src/data/books/tar';

// ---- montagem de TAR (ustar), como o `tar` do sistema faria ----
const BLOCK = 512;
function header(name: string, size: number, type = '0', prefix = ''): Uint8Array {
  const h = new Uint8Array(BLOCK);
  const put = (s: string, at: number) => [...s].forEach((ch, i) => (h[at + i] = ch.charCodeAt(0)));
  put(name, 0);
  put('0000644\0', 100);
  put('0000000\0', 108);
  put('0000000\0', 116);
  put(size.toString(8).padStart(11, '0') + '\0', 124);
  put('00000000000\0', 136);
  put('        ', 148);
  put(type, 156);
  put('ustar\0', 257);
  put('00', 263);
  if (prefix) put(prefix, 345);
  let sum = 0;
  for (const b of h) sum += b;
  put(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return h;
}
const pad = (b: Uint8Array) => {
  const out = new Uint8Array(Math.ceil(b.length / BLOCK) * BLOCK);
  out.set(b);
  return out;
};
const file = (name: string, data: Uint8Array, prefix = '') => [header(name, data.length, '0', prefix), pad(data)];
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};
const bytes = (n: number, v: number) => new Uint8Array(n).fill(v);
const src = (b: Uint8Array) => ({ size: b.length, read: async (o: number, n: number) => b.subarray(o, o + n) });

test('lista arquivos e lê cada um pelo intervalo', async () => {
  const tar = cat(...file('01.jpg', bytes(700, 1)), header('capitulo/', 0, '5'), ...file('02.png', bytes(10, 2), 'capitulo'), bytes(BLOCK * 2, 0));
  assert.ok(looksLikeTar(tar.subarray(0, 600)));
  const t = await TarFile.open(src(tar));
  assert.deepEqual([...t.entries.keys()], ['01.jpg', 'capitulo/02.png']);
  assert.deepEqual([...(await t.read('01.jpg'))], [...bytes(700, 1)]);
  assert.deepEqual([...(await t.read('CAPITULO/02.PNG'))], [...bytes(10, 2)]);
});

test('nome longo do GNU (L) e cabeçalho estendido do POSIX (x)', async () => {
  const long = `${'pasta-com-nome-muito-comprido/'.repeat(4)}pagina-001.jpg`;
  const longData = new TextEncoder().encode(long);
  const pax = new TextEncoder().encode(`${('path=pax/página 2.jpg\n'.length + 3)} path=pax/página 2.jpg\n`);
  const tar = cat(header('././@LongLink', longData.length, 'L'), pad(longData), ...file('trunc.jpg', bytes(5, 3)), header('PaxHeader', pax.length, 'x'), pad(pax), ...file('pg2.jpg', bytes(5, 4)), bytes(BLOCK * 2, 0));
  const t = await TarFile.open(src(tar));
  assert.deepEqual([...t.entries.keys()], [long, 'pax/página 2.jpg']);
});

test('o que não é TAR é recusado com erro claro', async () => {
  assert.equal(looksLikeTar(bytes(600, 7)), false);
  assert.equal(looksLikeTar(new TextEncoder().encode('PK\x03\x04 zip qualquer')), false);
  await assert.rejects(TarFile.open(src(bytes(1024, 7))), /TAR inválido/);
  await assert.rejects(TarFile.open(src(bytes(1024, 0))), /Nenhum arquivo/);
});
