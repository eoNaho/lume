import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCbz, buildEpub, buildE2eBackup, buildMobi, buildPdf, buildTxt, buildWav, E2E_TITLE } from '../scripts/e2eFixtures';
import { countDocs, parseBackup } from '../src/data/backup';
import { cbzPages } from '../src/data/books/cbz';
import { comicTitle, parseComicInfo } from '../src/data/books/comicInfo';
import { parseEpub } from '../src/data/books/epub';
import { mobiToEpub } from '../src/data/books/mobi';
import { parsePdfInfo } from '../src/data/books/pdfInfo';
import { sniffFormat } from '../src/data/books/sniff';
import { decodeText, textToHtml } from '../src/data/books/txt';
import { ZipFile } from '../src/data/books/zip';

// os livros dos testes de ponta a ponta precisam abrir no próprio app; aqui o app os lê como faria no aparelho

test('backup de teste: contém uma coleção que pode ser restaurada', () => {
  const backup = parseBackup(buildE2eBackup(), ['collections']);
  assert.equal(countDocs(backup.collections), 1);
  assert.deepEqual(backup.collections.collections[0], {
    id: 'e2e-backup-collection', name: 'Colecao E2E restaurada', bookIds: [], color: '#333333', onColor: '#ffffff',
  });
});

test('EPUB de teste: o app reconhece o formato e lê título, autor e capítulos', async () => {
  const bytes = buildEpub();
  assert.equal(sniffFormat('sem-nome', bytes.subarray(0, 100))?.ext, 'epub');
  const zip = await ZipFile.open({ size: bytes.length, read: async (o, n) => bytes.subarray(o, o + n) });
  const pkg = await parseEpub(zip);
  assert.equal(pkg.title, `${E2E_TITLE} EPUB`);
  assert.equal(pkg.author, 'Equipe Lume');
  assert.equal(pkg.spine.length, 2);
});

test('PDF de teste: cabeçalho, título e páginas', () => {
  const bytes = buildPdf();
  assert.equal(sniffFormat('sem-nome', bytes.subarray(0, 100))?.ext, 'pdf');
  const info = parsePdfInfo(bytes.subarray(0, 1024), bytes.subarray(Math.max(0, bytes.length - 4096)));
  assert.equal(info.title, `${E2E_TITLE} PDF`);
  assert.equal(info.pages, 2);
});

test('CBZ de teste: o app reconhece como quadrinho, lê as duas páginas e o título', async () => {
  const bytes = buildCbz();
  assert.equal(sniffFormat('sem-nome', bytes.subarray(0, 100))?.ext, 'cbz');
  const zip = await ZipFile.open({ size: bytes.length, read: async (o, n) => bytes.subarray(o, o + n) });
  assert.deepEqual(cbzPages(zip), ['001.png', '002.png']);
  const info = parseComicInfo(new TextDecoder().decode(await zip.read('ComicInfo.xml')));
  assert.ok(info);
  assert.equal(comicTitle(info), `${E2E_TITLE} CBZ`);
});

test('MOBI de teste: o app reconhece como MOBI e converte para um EPUB que abre', async () => {
  const bytes = buildMobi();
  const sniffed = sniffFormat('sem-nome', bytes.subarray(0, 100));
  // o arquivo é guardado já convertido, então a extensão final é .epub e `mobi` marca a conversão
  assert.equal(sniffed?.format, 'epub');
  assert.equal(sniffed?.ext, 'epub');
  assert.equal(sniffed?.mobi, true);
  const epub = mobiToEpub(bytes);
  const zip = await ZipFile.open({ size: epub.length, read: async (o, n) => epub.subarray(o, o + n) });
  const pkg = await parseEpub(zip);
  assert.equal(pkg.title, `${E2E_TITLE} MOBI`);
  assert.equal(pkg.spine.length, 1);
  assert.match(await zip.readText(pkg.spine[0].path), /casa iluminada/);
});

test('WAV de teste: o app reconhece como audiolivro e o cabeçalho bate com o tamanho', () => {
  const bytes = buildWav(3);
  assert.deepEqual(sniffFormat('sem-nome', bytes.subarray(0, 100)), { format: 'audio', ext: 'wav' });
  const v = new DataView(bytes.buffer);
  assert.equal(v.getUint32(4, true), bytes.length - 8);
  assert.equal(v.getUint32(40, true), 3 * 8000 * 2);
});

test('TXT de teste: vira parágrafos', () => {
  const html = textToHtml(decodeText(buildTxt()));
  assert.ok(html.startsWith(`<p>${E2E_TITLE} TXT</p>`));
  assert.ok((html.match(/<p>/g) ?? []).length > 30);
});
