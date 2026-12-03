import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Prefs } from '../src/core/prefs';
import { BOOK_SETTING_KEYS, effectiveReaderPrefs, sanitizeBookValues, snapshotBookValues, splitReaderPatch } from '../src/domain/readerSettings';

// só o que importa para estes testes; o resto das preferências não é lido aqui
const prefs = {
  id: 'prefs', readerFont: 'sans', readerSize: 17, readerLineSpacing: 1.6, readerJustify: false, readerHyphenate: false,
  readerMargin: 24, readerPdfZoom: 1, readerPaged: false, readerColumns: 1, readerIndent: 0, readerParagraphGap: 0.9,
  readerWeight: 400, readerPdfScroll: false, readerPdfCrop: false, readerTheme: 3, readerDim: 0, readerOrientation: 'default',
} as unknown as Prefs;

test('sem ajustes do livro, valem os globais (mesmo objeto)', () => {
  assert.equal(effectiveReaderPrefs(prefs, undefined), prefs);
  assert.equal(effectiveReaderPrefs(prefs, { id: 'b', values: {} }), prefs);
});

test('ajustes do livro passam por cima só nas chaves do livro', () => {
  const e = effectiveReaderPrefs(prefs, { id: 'b', values: { readerSize: 22, readerFont: 'serif' } });
  assert.equal(e.readerSize, 22);
  assert.equal(e.readerFont, 'serif');
  assert.equal(e.readerMargin, 24);
});

test('valores estranhos vindos da sincronização são ignorados', () => {
  const values = { readerSize: '22', readerTheme: 1, readerDim: 0.5, hack: true, readerJustify: true };
  assert.deepEqual(sanitizeBookValues(values, prefs), { readerJustify: true });
  assert.deepEqual(sanitizeBookValues(null, prefs), {});
  assert.equal(effectiveReaderPrefs(prefs, { id: 'b', values: values as never }).readerTheme, 3);
});

test('ligar "só neste livro" copia exatamente as chaves do livro', () => {
  const snap = snapshotBookValues(prefs);
  assert.deepEqual(Object.keys(snap).sort(), [...BOOK_SETTING_KEYS].sort());
  assert.equal(snap.readerSize, 17);
});

test('mudança é dividida entre livro e global quando o modo por livro está ligado', () => {
  const patch = { readerSize: 20, readerTheme: 1, readerDim: 0.2 };
  assert.deepEqual(splitReaderPatch(patch, true), { book: { readerSize: 20 }, global: { readerTheme: 1, readerDim: 0.2 } });
  assert.deepEqual(splitReaderPatch(patch, false), { book: {}, global: patch });
});

test('tema, brilho, orientação e teclas de volume nunca são por livro', () => {
  for (const k of ['readerTheme', 'readerDim', 'readerOrientation', 'readerVolumeKeys']) {
    assert.ok(!(BOOK_SETTING_KEYS as readonly string[]).includes(k), k);
  }
});
