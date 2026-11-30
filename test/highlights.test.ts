import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDocument, syncHighlightsScript } from '../src/data/books/epubRender';
import type { Note } from '../src/domain/types';
import { notesToMarkdown } from '../src/modules/notes/markdown';
import { highlightColors, highlightPalette } from '../src/theme/highlights';
import { contrast } from '../src/theme/packs';
import { readerThemes } from '../src/theme/tokens';

test('grifos coloridos preservam contraste AA em todos os temas do leitor', () => {
  for (const theme of readerThemes) {
    for (const color of highlightColors) {
      const swatch = highlightPalette[color][theme.scheme === 'dark' ? 'dark' : 'light'];
      assert.ok(contrast(theme.fg, swatch) >= 4.5, `${theme.name}: ${color}`);
    }
  }
});

test('grifos antigos continuam no documento e o mapa opcional preserva a cor escolhida', () => {
  const opts = { theme: readerThemes[0], fontFamily: 'sans', fontSize: 17 };
  const cfg = { ratio: 0, highlights: ['Trecho antigo', 'Trecho novo'] };
  const original = buildDocument('<p>Trecho antigo</p>', '', opts, cfg);
  assert.ok(original.includes('"hl":["Trecho antigo","Trecho novo"]'));
  const colored = buildDocument('<p>Trecho novo</p>', '', opts, { ...cfg, highlightColors: { 'Trecho novo': 'green' } });
  assert.ok(colored.includes('"colors":{"Trecho novo":"green"}'));
  assert.match(colored, /data-lume-color="green"/);
  assert.ok(!syncHighlightsScript(7, ['</script>']).includes('</script>'));
});

test('Markdown preserva a cor e o texto da nota presa ao grifo', () => {
  const note: Note = { id: 'n1', bookId: 'b1', kind: 'highlight', quote: 'Um trecho', page: 2, createdAt: 0 };
  const book = { title: 'Livro', author: 'Autora' };
  assert.match(notesToMarkdown(book, [note]), /— grifo, pág\. 2/);
  assert.match(notesToMarkdown(book, [{ ...note, color: 'blue', text: 'Minha anotação' }]), /Minha anotação\n\n— grifo 🟦, pág\. 2/);
});
