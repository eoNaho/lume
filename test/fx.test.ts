import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateFx } from '../src/theme/fx';

test('efeito é determinístico por livro e diferente entre livros', () => {
  const a = generateFx('vhs', 'cover', 156, 234, 'b1');
  const b = generateFx('vhs', 'cover', 156, 234, 'b1');
  const c = generateFx('vhs', 'cover', 156, 234, 'b2');
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.shapes, c.shapes);
});

test('formas ficam dentro da capa e "none" não gera nada', () => {
  assert.equal(generateFx('none', 'cover', 100, 150, 'x').shapes.length, 0);
  const w = 74;
  const h = 111;
  for (const s of generateFx('vhs', 'cover', w, h, 'b9').shapes) {
    if (s.t === 'circle') assert.ok(s.cx >= 0 && s.cx <= w && s.cy >= 0 && s.cy <= h);
    if (s.t === 'line') assert.ok(s.x1 >= -1 && s.y2 <= h + 1);
    assert.ok(!('o' in s) || (s.o > 0 && s.o <= 1));
  }
});

test('VHS tem mais desgaste que fosco e lombada tem menos que capa', () => {
  const vhs = generateFx('vhs', 'cover', 100, 150, 's').shapes.length;
  assert.ok(vhs > generateFx('paper', 'cover', 100, 150, 's').shapes.length);
  assert.ok(vhs > generateFx('matte', 'cover', 100, 150, 's').shapes.length);
  assert.ok(generateFx('vhs', 'spine', 36, 220, 's').shapes.length < vhs);
});
