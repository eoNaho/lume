import assert from 'node:assert/strict';
import test from 'node:test';
import { silentWavBase64 } from '../src/modules/read-aloud/silence';

test('WAV mudo tem cabeçalho válido e amostras de silêncio', () => {
  const b = Buffer.from(silentWavBase64(1, 8000), 'base64');
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  assert.equal(b.toString('ascii', 8, 12), 'WAVE');
  assert.equal(b.readUInt32LE(40), 8000);
  assert.equal(b.length, 44 + 8000);
  assert.ok(b.subarray(44).every((x) => x === 128));
});
