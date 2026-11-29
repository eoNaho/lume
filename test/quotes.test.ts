import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quoteToShareText } from '../src/modules/notes/markdown';

test('citação: aspas, autor, título e página', () => {
  const t = quoteToShareText({ quote: '  Havia   uma pedra\nno caminho. ', page: 12 }, { title: 'Antologia', author: 'Drummond' });
  assert.equal(t, '“Havia uma pedra no caminho.”\n\n— Drummond, Antologia (pág. 12)');
});

test('citação: sem livro nem página, só o trecho; com nota, inclui o comentário', () => {
  assert.equal(quoteToShareText({ quote: 'oi', page: 0 }), '“oi”');
  assert.match(quoteToShareText({ quote: 'oi', text: 'concordo', page: 3 }), /\n\nconcordo/);
});
