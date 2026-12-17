import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mayIndex } from '../src/modules/search/power';

test('indexação: carregando sempre pode; bateria fraca ou economia de energia esperam', () => {
  assert.equal(mayIndex(0.05, true, true), true);
  assert.equal(mayIndex(0.5, false, true), false);
  assert.equal(mayIndex(0.1, false, false), false);
  assert.equal(mayIndex(0.2, false, false), true);
  assert.equal(mayIndex(-1, false, false), true);
});
