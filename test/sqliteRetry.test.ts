import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retrySqliteLock } from '../src/data/sqliteRetry';

test('aguarda bloqueios transitórios do SQLite e retorna o resultado', async () => {
  let attempts = 0;
  const delays: number[] = [];
  const result = await retrySqliteLock(async () => {
    if (++attempts < 3) throw new Error('database is locked');
    return 'aberto';
  }, async (ms) => { delays.push(ms); });
  assert.equal(result, 'aberto');
  assert.deepEqual(delays, [200, 400]);
});

test('limita tentativas e não repete erros que não sejam bloqueio', async () => {
  let attempts = 0;
  await assert.rejects(retrySqliteLock(async () => { attempts++; throw new Error('SQLITE_BUSY'); }, async () => {}), /SQLITE_BUSY/);
  assert.equal(attempts, 4);
  attempts = 0;
  await assert.rejects(retrySqliteLock(async () => { attempts++; throw new Error('banco corrompido'); }, async () => {}), /corrompido/);
  assert.equal(attempts, 1);
});
