import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILTIN_THEMES, checkTheme, contrast, readableOn } from '../src/theme/packs';
import { accents, palettes, readerThemes } from '../src/theme/tokens';

const AA = 4.5;

test('contraste AA: texto, texto suave e apagado sobre fundo e cartões, nas 3 paletas', () => {
  const bad: string[] = [];
  for (const [mode, p] of Object.entries(palettes)) {
    for (const fgName of ['text', 'dim', 'faint'] as const) {
      for (const bgName of ['bg', 'surface', 'surface2'] as const) {
        const r = contrast(p[fgName], p[bgName]);
        if (r < AA) bad.push(`${mode}: ${fgName} sobre ${bgName} = ${r.toFixed(2)}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('contraste AA: texto calculado para cada cor de destaque (é o que o useTheme usa)', () => {
  const bad = accents
    .map((a) => [a, contrast(readableOn(a), a)] as const)
    .filter(([, r]) => r < AA)
    .map(([a, r]) => `${a} = ${r.toFixed(2)}`);
  assert.deepEqual(bad, []);
});

test('contraste AA: texto secundário dos temas de leitura sobre o fundo deles', () => {
  const bad = readerThemes
    .filter((t) => contrast(t.fg, t.bg) < AA || contrast(t.sub, t.bg) < AA)
    .map((t) => `${t.name}: texto ${contrast(t.fg, t.bg).toFixed(2)}, suave ${contrast(t.sub, t.bg).toFixed(2)}`);
  assert.deepEqual(bad, []);
});

test('temas prontos não geram aviso de contraste', () => {
  for (const t of BUILTIN_THEMES) assert.deepEqual(checkTheme(t), [], t.name);
});

test('AMOLED: o fundo é preto de verdade (#000000), para os pixels ficarem apagados', () => {
  assert.equal(palettes.amoled.bg, '#000000');
  assert.equal(readerThemes.find((t) => t.id === 'night')?.bg, '#000000');
});
