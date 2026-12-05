import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canOfferDownload, mb, mergePage, metaLine, rowState } from '../src/modules/server-library/logic';
import { formatEditionLabel, groupProviderItems, splitSeriesTitle } from '../src/modules/server-library/series';
import type { ProviderItem } from '../src/data/server/library';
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

test('agrupador de séries reúne capítulos do HQ Now, volumes do MangaDex e mantém livros avulsos', () => {
  assert.equal(formatEditionLabel('Capítulo 1'), '#1');
  assert.equal(formatEditionLabel('Capítulo 2: A Queda'), '#2 · A Queda');
  assert.equal(splitSeriesTitle('Batman: Anual — Capítulo 1', 'hqnow', '10:1')?.seriesKey, 'hqnow:10');

  const items: ProviderItem[] = [
    { ref: '10:1', title: 'Batman: Anual — Capítulo 1', author: 'DC Comics', language: 'pt', year: null, genre: 'HQ', description: '', cover: null, formats: [{ format: 'cbz', size: null }], libraryId: null, providerId: 'hqnow', providerName: 'HQ Now' },
    { ref: '10:2', title: 'Batman: Anual — Capítulo 2', author: 'DC Comics', language: 'pt', year: null, genre: 'HQ', description: '', cover: null, formats: [{ format: 'cbz', size: null }], libraryId: null, providerId: 'hqnow', providerName: 'HQ Now' },
    { ref: '9e107c4a-ad46-4fcf-9ca1-98f21c6ec2a3|pt-br|v:1', title: 'Yuusha — Vol. 1', author: 'Autor', language: 'pt', year: null, genre: 'Mangá', description: '', cover: null, formats: [{ format: 'cbz', size: null }], libraryId: null, providerId: 'mangadex', providerName: 'MangaDex' },
    { ref: '9e107c4a-ad46-4fcf-9ca1-98f21c6ec2a3|pt-br|v:2', title: 'Yuusha — Vol. 2', author: 'Autor', language: 'pt', year: null, genre: 'Mangá', description: '', cover: null, formats: [{ format: 'cbz', size: null }], libraryId: null, providerId: 'mangadex', providerName: 'MangaDex' },
    { ref: 'solo-1', title: 'Dom Casmurro', author: 'Machado de Assis', language: 'pt', year: 1899, genre: 'Romance', description: '', cover: null, formats: [{ format: 'epub', size: null }], libraryId: null, providerId: 'gutenberg', providerName: 'Project Gutenberg' },
  ];

  const grouped = groupProviderItems(items, 'hqnow');
  assert.equal(grouped.totalItems, 5);
  assert.equal(grouped.seriesCount, 2);
  assert.equal(grouped.rows.length, 3);
  assert.equal(grouped.rows[0].kind, 'series');
  if (grouped.rows[0].kind === 'series') {
    assert.equal(grouped.rows[0].title, 'Batman: Anual');
    assert.deepEqual(grouped.rows[0].editions.map((e) => e.label), ['#1', '#2']);
  }
  assert.equal(grouped.rows[1].kind, 'series');
  if (grouped.rows[1].kind === 'series') {
    assert.equal(grouped.rows[1].title, 'Yuusha');
    assert.deepEqual(grouped.rows[1].editions.map((e) => e.label), ['Vol. 1', 'Vol. 2']);
  }
  assert.equal(grouped.rows[2].kind, 'single');
});
