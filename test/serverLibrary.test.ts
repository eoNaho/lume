import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canOfferDownload, mb, mergePage, metaLine, rowState } from '../src/modules/server-library/logic';
import type { Book } from '../src/domain/types';

const book = { id: 'bk1' } as Book;

test('linha: já no aparelho abre; só o registro (sem arquivo) ainda baixa', () => {
  assert.deepEqual(rowState(book, true, undefined, undefined), { kind: 'open' });
  assert.deepEqual(rowState(book, false, undefined, undefined), { kind: 'download' });
  assert.deepEqual(rowState(undefined, false, undefined, undefined), { kind: 'download' });
});

test('linha: andamento do download tem prioridade, depois a etapa em curso', () => {
  assert.deepEqual(rowState(undefined, false, 0.456, 'O servidor está baixando…'), { kind: 'busy', pct: 46, label: 'Baixando para o aparelho' });
  assert.deepEqual(rowState(undefined, false, undefined, 'O servidor está baixando…'), { kind: 'busy', pct: null, label: 'O servidor está baixando…' });
  assert.deepEqual(rowState(book, true, 0, undefined), { kind: 'busy', pct: 0, label: 'Baixando para o aparelho' }); // 0% também conta
});

test('tamanho legível', () => {
  assert.equal(mb(500), '1 KB');
  assert.equal(mb(2048), '2 KB');
  assert.equal(mb(1_500_000), '1.4 MB');
});

test('próxima página não repete o que já estava', () => {
  const a = [{ id: 'x' }, { id: 'y' }];
  const b = [{ id: 'y' }, { id: 'z' }, { id: 'z' }];
  assert.deepEqual(mergePage(a, b, (t) => t.id).map((t) => t.id), ['x', 'y', 'z']);
  assert.deepEqual(mergePage([], b, (t) => t.id).length, 2);
});

test('obra sem download público some da lista quando o ajuste está ligado', () => {
  assert.equal(canOfferDownload({ canDownload: false }), false);
  assert.equal(canOfferDownload({ canDownload: false, libraryId: 'lib1' }), true);
  assert.equal(canOfferDownload({ canDownload: true }), true);
  assert.equal(canOfferDownload({}), true);
});

test('resumo de uma linha ignora o que falta', () => {
  assert.equal(metaLine({ format: 'epub', size: 1_500_000, by: 'Ana' }), 'EPUB · 1.4 MB · por Ana');
  assert.equal(metaLine({ format: 'pdf', year: 1899, language: 'pt' }), 'PDF · 1899 · PT');
  assert.equal(metaLine({}), '');
});
