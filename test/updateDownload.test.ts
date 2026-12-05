import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isInterruptedUpdateDownload, prepareUpdateFile } from '../src/data/updates/download';

test('identifica interrupção de rede sem ocultar falhas de outro tipo', () => {
  assert.equal(isInterruptedUpdateDownload(new Error('Call to function FileSystem.downloadFileAsync has been rejected. Caused by: java.net.SocketException: Software caused connection abort')), true);
  assert.equal(isInterruptedUpdateDownload(new Error('Unable to resolve host')), true);
  assert.equal(isInterruptedUpdateDownload(new Error('O APK falhou na verificação')), false);
});

const hash = 'a'.repeat(64);
function fakeFile(exists: boolean, digest = hash) {
  return {
    exists, size: 2 * 1024 * 1024, removed: 0,
    delete() { this.exists = false; this.removed++; },
    async digest() { return digest; },
  };
}

test('reutiliza APK verificado ao tentar abrir o instalador novamente', async () => {
  const file = fakeFile(true);
  const phases: string[] = [];
  const result = await prepareUpdateFile(file, hash, async () => { throw new Error('download desnecessário'); }, (phase) => phases.push(phase));
  assert.equal(result, file);
  assert.deepEqual(phases, ['verify']);
});

test('descarta cache inválido, baixa e verifica o novo arquivo', async () => {
  const old = fakeFile(true, 'b'.repeat(64));
  const fresh = fakeFile(true);
  const phases: string[] = [];
  const result = await prepareUpdateFile(old, hash, async () => fresh, (phase) => phases.push(phase));
  assert.equal(result, fresh);
  assert.equal(old.removed, 1);
  assert.deepEqual(phases, ['verify', 'download', 'verify']);
});

test('uma cópia que não pode ser lida é substituída', async () => {
  const old = fakeFile(true);
  old.digest = async () => { throw new Error('arquivo ilegível'); };
  const fresh = fakeFile(true);
  assert.equal(await prepareUpdateFile(old, hash, async () => fresh, () => {}), fresh);
  assert.equal(old.removed, 1);
});

test('remove arquivo parcial se o download falhar ou a verificação não passar', async () => {
  const partial = fakeFile(false);
  await assert.rejects(prepareUpdateFile(partial, hash, async () => {
    partial.exists = true;
    throw new Error('sem conexão');
  }, () => {}), /sem conexão/);
  assert.equal(partial.exists, false);
  const bad = fakeFile(true, 'b'.repeat(64));
  await assert.rejects(prepareUpdateFile(fakeFile(false), hash, async () => bad, () => {}), /verificação/);
  assert.equal(bad.exists, false);
});
