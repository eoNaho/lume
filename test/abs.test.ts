import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesToImport, normalizeAbsUrl, parseItem, parseItemList, parseLibraries, safeName } from '../src/data/abs/parse';

test('endereço do servidor: esquema, barra final e /api', () => {
  assert.equal(normalizeAbsUrl('abs.casa.lan:13378'), 'http://abs.casa.lan:13378');
  assert.equal(normalizeAbsUrl('https://abs.exemplo.com/audiobookshelf/api/'), 'https://abs.exemplo.com/audiobookshelf');
  assert.equal(normalizeAbsUrl('  '), null);
  assert.equal(normalizeAbsUrl('ftp://x'), null);
});

test('só bibliotecas de livros (podcast fica de fora)', () => {
  const libs = parseLibraries({ libraries: [{ id: 'l1', name: 'Audiolivros', mediaType: 'book' }, { id: 'l2', name: 'Podcasts', mediaType: 'podcast' }, { name: 'sem id' }] });
  assert.deepEqual(libs, [{ id: 'l1', name: 'Audiolivros', mediaType: 'book' }]);
});

test('lista e busca viram o mesmo resumo', () => {
  const item = {
    id: 'li_1',
    media: { metadata: { title: 'Dom Casmurro', authorName: 'Machado de Assis', narratorName: 'Ana Lima', seriesName: 'Romances #2' }, duration: 3600, numAudioFiles: 3, ebookFileFormat: null },
  };
  const list = parseItemList({ results: [item, { id: 'sem título', media: {} }], total: 41 });
  assert.equal(list.total, 41);
  assert.deepEqual(list.items[0], { id: 'li_1', title: 'Dom Casmurro', author: 'Machado de Assis', narrator: 'Ana Lima', series: 'Romances', duration: 3600, audioFiles: 3 });
  const search = parseItemList({ book: [{ libraryItem: item, matchKey: 'title' }], authors: [] });
  assert.equal(search.items[0].title, 'Dom Casmurro');
});

test('item completo: faixas em ordem (sem as excluídas), capítulos, série, ano e sinopse', () => {
  const it = parseItem({
    id: 'li_2',
    media: {
      metadata: {
        title: 'O Alienista',
        authors: [{ id: 'a', name: 'Machado de Assis' }],
        narrators: ['Bia Souza', 'Caio'],
        series: [{ id: 's', name: 'Contos', sequence: '1.5' }],
        publishedYear: '1882',
        description: '<p>Um médico <b>funda</b> a Casa Verde.</p>',
        language: 'Portuguese',
        genres: ['Clássicos', 'Conto'],
      },
      audioFiles: [
        { index: 2, ino: '22', metadata: { filename: '02 - Parte.mp3', ext: '.mp3', size: 200 }, duration: 100 },
        { index: 1, ino: '11', metadata: { filename: '01 - Parte.mp3', ext: '.mp3', size: 100 }, duration: 50 },
        { index: 3, ino: '33', metadata: { filename: 'extra.mp3', ext: '.mp3' }, exclude: true },
      ],
      chapters: [{ id: 1, start: 50, end: 150, title: 'II' }, { id: 0, start: 0, end: 50, title: 'I' }],
      ebookFile: null,
    },
  });
  assert.ok(it);
  assert.deepEqual(it.files.map((f) => f.ino), ['11', '22']);
  assert.equal(it.files[0].ext, 'mp3');
  assert.equal(it.author, 'Machado de Assis');
  assert.equal(it.narrator, 'Bia Souza, Caio');
  assert.deepEqual([it.series, it.seriesIndex, it.year], ['Contos', 1.5, 1882]);
  assert.equal(it.description, 'Um médico funda a Casa Verde.');
  assert.equal(it.duration, 150);
  assert.deepEqual(it.chapters, [{ title: 'I', start: 0 }, { title: 'II', start: 50 }]);
  assert.deepEqual(filesToImport(it), { kind: 'audio', files: it.files });
});

test('item só com e-book baixa o e-book; sem nada, não há o que importar', () => {
  const ebook = parseItem({ id: 'li_3', media: { metadata: { title: 'Livro' }, audioFiles: [], ebookFile: { ino: '9', metadata: { filename: 'livro.epub', ext: '.epub' } } } });
  assert.deepEqual(filesToImport(ebook!), { kind: 'ebook', files: [{ ino: '9', name: 'livro.epub', ext: 'epub', size: undefined, duration: undefined }] });
  const empty = parseItem({ id: 'li_4', media: { metadata: { title: 'Vazio' } } });
  assert.equal(filesToImport(empty!), null);
  assert.equal(safeName('a/b:c?.mp3'), 'a_b_c_.mp3');
});

test('progresso do ABS: lê posição e fim, ignora resposta sem posição', async () => {
  const { parseProgress } = await import('../src/data/abs/parse');
  assert.deepEqual(parseProgress({ currentTime: 120.5, duration: 3600, isFinished: false, lastUpdate: 1700000000000 }), { currentTime: 120.5, duration: 3600, finished: false, lastUpdate: 1700000000000 });
  assert.equal(parseProgress({ isFinished: true }), null);
  assert.equal(parseProgress({ currentTime: -3 }), null);
  assert.equal(parseProgress('x'), null);
});
