import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CARD_H,
  CARD_STORY_H,
  QUOTE_CARD_STYLES,
  clipQuote,
  quoteCardHeight,
  quoteFontSize,
  resolveQuoteCardPalette,
} from '../src/modules/notes/quoteCard';
import { contrast } from '../src/theme/packs';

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

test('quoteCardHeight alterna retrato 4:5 e Stories 9:16', () => {
  assert.equal(quoteCardHeight('portrait'), CARD_H);
  assert.equal(quoteCardHeight('story'), CARD_STORY_H);
  assert.ok(CARD_STORY_H > CARD_H);
});

test('resolveQuoteCardPalette garante contraste legível nos 4 estilos editoriais', () => {
  for (const style of QUOTE_CARD_STYLES) {
    const pal = resolveQuoteCardPalette(style, {
      dominant: '#B55B24',
      coverBg: '#172431',
      coverFg: '#EAE3D7',
      accent: '#B33B2E',
    });
    assert.ok(contrast(pal.fg, pal.bg) >= 4.5, `contraste fg insuficiente em ${style}`);
    assert.ok(contrast(pal.muted, pal.bg) >= 4.0, `contraste muted insuficiente em ${style}`);
  }
});
