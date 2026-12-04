import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import { cbrToCbz, CbrError } from '../src/library/cbr.js';

// RAR de teste do repositório do node-unrar-js (MIT): RAR4 comprimido de verdade (1 MB vira 5 KB), com pastas e nomes em chinês
const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', name)));

test('RAR comprimido vira zip com os mesmos arquivos e conteúdo', async () => {
  const { zip, files } = await cbrToCbz(fixture('FolderTest.rar'));
  assert.equal(files, 2);
  const out = unzipSync(zip);
  assert.deepEqual(Object.keys(out).sort(), ['Folder1/Folder Space/long.txt', 'Folder1/Folder 中文/2中文.txt']);
  assert.equal(out['Folder1/Folder Space/long.txt'].length, 1049076);
  assert.equal(out['Folder1/Folder 中文/2中文.txt'].length, 15);
});

test('RAR com senha dá erro claro', async () => {
  await assert.rejects(cbrToCbz(fixture('HeaderEnc1234.rar')), (e: unknown) => e instanceof CbrError && e.code === 'encrypted');
});

test('o que não é RAR é recusado; RAR cortado vira "corrompido"', async () => {
  await assert.rejects(cbrToCbz(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0, 0])), (e: unknown) => e instanceof CbrError && e.code === 'not_rar');
  const cut = fixture('FolderTest.rar').subarray(0, 300);
  await assert.rejects(cbrToCbz(cut), (e: unknown) => e instanceof CbrError && (e.code === 'broken' || e.code === 'empty'));
});
