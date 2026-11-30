import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canHighlight, isLookupWord, locateQuote, translateUrl } from '../src/data/books/selection';
import { readerCss } from '../src/data/books/epubRender';
import { readerThemes } from '../src/theme/tokens';

test('uma palavra vai ao dicionário; frase vai ao tradutor e ao grifo', () => {
  assert.equal(isLookupWord('casa'), true);
  assert.equal(isLookupWord('guarda-chuva'), true);
  assert.equal(isLookupWord('uma casa'), true);
  assert.equal(isLookupWord('a'.repeat(81)), false);
  assert.equal(canHighlight('casa'), false);
  assert.equal(canHighlight('um trecho maior'), true);
});

test('grifo acha o trecho mesmo com quebra de linha no meio', () => {
  const hay = 'um trecho\nque atravessa\nparágrafos';
  const hit = locateQuote(hay, 'trecho que atravessa');
  assert.ok(hit);
  assert.equal(hay.slice(hit.start, hit.end).replace(/\s+/g, ' '), 'trecho que atravessa');
});

test('o link do tradutor leva o trecho inteiro, não só a primeira palavra', () => {
  const url = translateUrl('The quick brown fox', 'pt');
  assert.match(url, /^https:\/\/translate\.google\.com\//);
  assert.match(url, /tl=pt/);
  assert.match(url, /text=The%20quick%20brown%20fox/);
});

test('a margem do EPUB entra no CSS e os temas escuros usam grifo escuro', () => {
  const css = readerCss({
    theme: readerThemes.find((t) => t.id === 'dusk')!,
    fontFamily: 'serif',
    fontSize: 18,
    pageMargin: 40,
  });
  assert.match(css, /padding:28px 40px 64px/);
  assert.match(css, /data-lume-color="yellow"[^}]*#574410/);
});
