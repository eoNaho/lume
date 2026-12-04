import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CASSETTE_RATIO, cassetteGeometry, cassetteSize } from '../src/visual-engine/generators/cassette';

const inside = (inner: { x: number; y: number; w: number; h: number }, outer: { x: number; y: number; w: number; h: number }) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w + 1e-9 && inner.y + inner.h <= outer.y + outer.h + 1e-9;

test('tamanho segue a proporção da fita e a faixa de altura das lombadas', () => {
  const small = cassetteSize(118, 148, 0);
  const big = cassetteSize(118, 148, 1);
  assert.ok(small.height < 118 && big.height <= 148);
  assert.ok(small.height < big.height);
  assert.ok(Math.abs(big.width / big.height - CASSETTE_RATIO) < 0.02);
});

test('peças cabem umas nas outras: etiqueta na caixa, janela e listra na etiqueta, título entre elas', () => {
  for (const [w, h] of [[60, 95], [90, 145], [40, 64]]) {
    const g = cassetteGeometry(3, 4, w, h, 0.5);
    assert.ok(inside(g.label, g.shell), `etiqueta ${w}x${h}`);
    assert.ok(inside(g.window, g.label), `janela ${w}x${h}`);
    assert.ok(inside(g.stripe, g.label), `listra ${w}x${h}`);
    assert.ok(g.title.cx > g.stripe.x + g.stripe.w && g.title.cx < g.window.x);
    for (const reel of g.reels) {
      assert.ok(reel.cy - reel.tape >= g.window.y - 1e-9 && reel.cy + reel.tape <= g.window.y + g.window.h + 1e-9, 'fita dentro da janela');
      assert.ok(reel.cx - reel.tape >= g.window.x - 1e-9 && reel.cx + reel.tape <= g.window.x + g.window.w + 1e-9);
    }
    // abertura do cabeçote na borda direita
    assert.equal(g.head[0][0], 3 + w);
  }
});

test('fita anda com o progresso: começo cheio em cima, fim cheio embaixo', () => {
  const start = cassetteGeometry(0, 0, 60, 95, 0);
  const end = cassetteGeometry(0, 0, 60, 95, 1);
  assert.ok(start.reels[0].tape > start.reels[1].tape);
  assert.equal(start.reels[1].tape, start.reels[1].hub);
  assert.ok(end.reels[1].tape > end.reels[0].tape);
  assert.equal(end.reels[0].tape, end.reels[0].hub);
  // progresso inválido não quebra
  assert.equal(cassetteGeometry(0, 0, 60, 95, Number.NaN).reels[1].tape, start.reels[1].tape);
});
