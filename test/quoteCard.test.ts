import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipQuote, quoteFontSize } from '../src/modules/notes/quoteCard';

test('texto curto passa inteiro, com espaços normalizados', () => {
  assert.equal(clipQuote('  Era   uma\nvez.  '), 'Era uma vez.');
});

test('texto longo é cortado no fim de uma palavra e termina em reticências', () => {
  const t = 'palavra '.repeat(100);
  const c = clipQuote(t, 50);
  assert.ok(c.length <= 50);
  assert.ok(c.endsWith('…'));
  assert.ok(!/\s…$/.test(c));
  assert.ok(c.slice(0, -1).split(' ').every((w) => w === 'palavra'));
});

test('uma palavra gigante sem espaço ainda é cortada', () => {
  const c = clipQuote('x'.repeat(1000), 100);
  assert.equal(c.length, 100);
  assert.ok(c.endsWith('…'));
});

test('a letra diminui conforme a citação cresce', () => {
  const sizes = [10, 100, 200, 400].map(quoteFontSize);
  assert.deepEqual([...sizes].sort((a, b) => b - a), sizes);
  assert.ok(sizes[0] > sizes[3]);
});
