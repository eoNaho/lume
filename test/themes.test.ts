import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILTIN_THEMES, checkTheme, contrast, derivePalette, exportTheme, findTheme, mix, parseTheme } from '../src/theme/packs';

test('contraste: preto/branco = 21 e igual é 1', () => {
  assert.equal(Math.round(contrast('#000000', '#FFFFFF')), 21);
  assert.equal(contrast('#336699', '#336699'), 1);
});

test('mix nas pontas e no meio', () => {
  assert.equal(mix('#000000', '#FFFFFF', 0), '#000000');
  assert.equal(mix('#000000', '#FFFFFF', 1), '#FFFFFF');
  assert.equal(mix('#000000', '#FFFFFF', 0.5), '#808080');
});

test('todo tema embutido é legível e tem ids únicos', () => {
  for (const t of BUILTIN_THEMES) assert.deepEqual(checkTheme(t), [], `${t.name} tem contraste ruim`);
  assert.equal(new Set(BUILTIN_THEMES.map((t) => t.id)).size, BUILTIN_THEMES.length);
});

test('paleta derivada: fundo exato, camadas sobem, claro e escuro coerentes', () => {
  const d = derivePalette({ base: 'dark', bg: '#000000', text: '#EDE7DE', accent: '#C8372D' });
  assert.equal(d.bg, '#000000');
  assert.ok(contrast(d.surface3, d.bg) > contrast(d.surface, d.bg));
  const l = derivePalette({ base: 'light', bg: '#F4F0E6', text: '#1A1816', accent: '#C8372D' });
  assert.ok(contrast(l.text, l.bg) > 10);
});

test('aviso de contraste pega combinação ruim', () => {
  const w = checkTheme({ base: 'dark', bg: '#222222', text: '#2A2A2A', accent: '#232323' });
  assert.ok(w.length >= 3);
});

test('exportar e importar volta igual; entradas ruins dão erro claro', () => {
  const t = BUILTIN_THEMES[0];
  const back = parseTheme(exportTheme(t));
  assert.deepEqual(back, { name: t.name, base: t.base, bg: t.bg, text: t.text, accent: t.accent, coverEffect: t.coverEffect });
  assert.throws(() => parseTheme('nada'), /JSON inválido/);
  assert.throws(() => parseTheme('{"lumeTheme":2}'), /não é um tema/);
  assert.throws(() => parseTheme(JSON.stringify({ lumeTheme: 1, name: 'x', base: 'dark', bg: 'red', text: '#FFFFFF', accent: '#000000' })), /inválida/);
  assert.throws(() => parseTheme(JSON.stringify({ lumeTheme: 1, name: 'x', base: 'dark', bg: '#000000', text: '#FFFFFF', accent: '#000000', coverEffect: 'x' })), /Efeito/);
});

test('findTheme acha embutido e personalizado', () => {
  const mine = { id: 'th_1', name: 'meu', base: 'dark' as const, bg: '#000000', text: '#FFFFFF', accent: '#FF0000' };
  assert.equal(findTheme('builtin:floresta', [])?.name, 'Floresta');
  assert.equal(findTheme('th_1', [mine])?.name, 'meu');
  assert.equal(findTheme('nada', [mine]), undefined);
});
