import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { buildDocument, openPassageScript } from '../src/data/books/epubRender';
import { chunkText, epubSearchChunks, matchExpression, pdfSearchChunks, SEARCH_RESULTS, SEARCH_SCHEMA, snippetMark, supportsLibrarySearch, txtFileSearchChunks, txtSearchChunks } from '../src/data/books/librarySearch';
import { buildPdfExtractionDocument } from '../src/data/books/pdfExtractionHtml';
import { PDF_RANGE_BYTES, PDF_RANGE_JS, sendPdfRange, validPdfRange } from '../src/data/books/pdfRange';
import { decodeTextBlock, detectTextStream } from '../src/data/books/txt';
import { ZipFile } from '../src/data/books/zip';
import { readerThemes } from '../src/theme/tokens';

test('a sobreposição preserva passagens que atravessam a divisão', () => {
  const text = 'Um começo com bastante conteúdo. Uma passagem com duas palavras. Aqui chega o fim do parágrafo.';
  const chunks = [...chunkText(text, 44, 17)];
  assert.ok(chunks.length > 1);
  assert.ok(chunks.some(({ text }) => text.includes('passagem com duas')));
  for (const chunk of chunks) assert.equal(chunk.text, text.slice(chunk.start, chunk.start + chunk.text.length));
  assert.deepEqual([...chunkText('')], []);
});

test('EPUB gera posição do capítulo e pula entrada ausente', async () => {
  const bytes = zipSync({
    'META-INF/container.xml': strToU8('<container><rootfile full-path="book.opf"/></container>'),
    'book.opf': strToU8('<package><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="bad" href="missing.xhtml" media-type="application/xhtml+xml"/><item id="last" href="last.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/><itemref idref="bad"/><itemref idref="last"/></spine></package>'),
    'one.xhtml': strToU8('<html><body><p>Primeiro capítulo</p></body></html>'),
    'last.xhtml': strToU8('<html><body><p>Último capítulo</p></body></html>'),
  });
  const zip = await ZipFile.open({ size: bytes.length, read: async (start, length) => bytes.subarray(start, start + length) });
  const chunks = [];
  for await (const chapter of epubSearchChunks(zip)) chunks.push(...chapter);
  assert.deepEqual(chunks.map(({ chapter, text, label }) => [chapter, text, label]), [
    [0, 'Primeiro capítulo', 'Capítulo 1'],
    [2, 'Último capítulo', 'Capítulo 3'],
  ]);
  assert.equal(chunks[0].page, 0);
  assert.ok(chunks[1].page >= chunks[0].page);
});

test('FTS5 encontra uma frase sem acento e funciona com índice parcial', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(SEARCH_SCHEMA);
    const find = db.prepare(SEARCH_RESULTS);
    const query = matchExpression('ACAO HERO')!;
    assert.deepEqual(find.all(query), []);
    const insert = db.prepare('INSERT INTO chunks (bookId, chapter, label, page, start, text) VALUES (?, ?, ?, ?, ?, ?)');
    insert.run('book', 2, 'Capítulo 3', 11, 0, 'Antes da ação heróica que salvou a cidade.');
    insert.run('other', 0, 'Capítulo 1', 0, 0, 'Uma ação, mas sem o mesmo adjetivo.');
    const [row] = find.all(query);
    assert.equal(row.bookId, 'book');
    assert.equal(row.chapter, 2);
    assert.equal(row.matchOffset, 9);
    assert.equal(snippetMark(String(row.snippet)), 'ação heróica');
    db.prepare('DELETE FROM chunks WHERE bookId = ?').run('book');
    assert.deepEqual(find.all(query), []);
    assert.equal(matchExpression('" : * ( )'), null);
    assert.equal(matchExpression('a OR "b"'), '"a OR b"*');
  } finally {
    db.close();
  }
});

test('o HTML do EPUB monta uma ponte válida para abrir a passagem', () => {
  const html = buildDocument('<p>Um <em>trecho</em> no livro</p>', '', {
    theme: readerThemes[0], fontFamily: 'sans', fontSize: 17,
  }, { ratio: 0, highlights: [] });
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.doesNotThrow(() => new Function(scripts[1][1]));
  assert.match(scripts[1][1], /window\.__focusMatch/);
  assert.match(scripts[1][1], /t:'select'/);
  assert.match(scripts[1][1], /t:'chrome'/);
});

test('TXT reaproveita a decodificação do leitor e indexa frases entre linhas', () => {
  const bytes = Buffer.from('Primeira ação\r\nheroica\r\n\r\n' + 'Isso ocupa espaço. '.repeat(250), 'latin1');
  const chunks = [...txtSearchChunks(bytes)].flat();
  assert.match(chunks[0].text, /Primeira ação heroica/);
  assert.equal(chunks[0].label, 'Página estimada 1');
  assert.ok(chunks.at(-1)!.page > chunks[0].page);
  assert.ok(chunks.every(({ chapter }) => chapter === 0));
  assert.deepEqual([...txtSearchChunks(Buffer.from(' \r\n '))], []);
  assert.equal(supportsLibrarySearch('txt'), true);
  assert.equal(supportsLibrarySearch('cbz'), false);
});

test('TXT grande é lido por partes, sem perder caractere cortado entre pedaços', async () => {
  const raw = Buffer.from('\uFEFFCapítulo ação\r\n\r\n' + 'Ação heroica com coração e pão. '.repeat(200), 'utf8');
  const src = {
    size: raw.length,
    read: async (offset: number, length: number) => raw.subarray(offset, offset + length),
  };
  const info = detectTextStream(raw.subarray(0, 64));
  assert.equal(info.encoding, 'utf8');
  assert.equal(info.skip, 3);

  // pedaços pequenos cortam acentos no meio de propósito
  const chunks = [];
  for await (const batch of txtFileSearchChunks(src, 64)) chunks.push(...batch);
  assert.ok(chunks.length > 1);
  const all = chunks.map(({ text }) => text).join(' ');
  assert.ok(!all.includes('\uFFFD'));
  assert.match(all, /Capítulo ação/);
  assert.match(all, /coração/);
  let reconstructed = '';
  for (const chunk of chunks) reconstructed += chunk.text.slice(Math.max(0, reconstructed.length - chunk.start));
  assert.equal((reconstructed.match(/Ação heroica/g) ?? []).length, 200);
  assert.ok(chunks.at(-1)!.page >= chunks[0].page);
});

test('TXT em blocos encontra uma frase que cruza o limite de leitura', async () => {
  const bytes = Buffer.from('antes palavras especiais depois', 'utf8');
  const source = { size: bytes.length, read: async (offset: number, size: number) => bytes.subarray(offset, offset + size) };
  const chunks = [];
  for await (const batch of txtFileSearchChunks(source, 10)) chunks.push(...batch);
  assert.ok(chunks.some(({ text }) => text.includes('palavras especiais')));
  await assert.rejects(async () => { for await (const _ of txtFileSearchChunks(source, 0)) { /* valida o tamanho */ } }, RangeError);
});

test('TXT em UTF-16 e Windows-1252 também é indexado por partes', async () => {
  const utf16 = Buffer.from('\uFEFFEra uma vez', 'utf16le');
  const source = (raw: Buffer) => ({ size: raw.length, read: async (o: number, l: number) => raw.subarray(o, o + l) });
  const utf16Chunks = [];
  for await (const batch of txtFileSearchChunks(source(utf16), 3)) utf16Chunks.push(...batch);
  assert.equal(utf16Chunks.map(({ text }) => text).join(' '), 'Era uma vez');

  const latin = Buffer.from('Ação e coração', 'latin1'); // sem UTF-8 válido: cai no Windows-1252
  assert.equal(detectTextStream(latin).encoding, 'cp1252');
  assert.equal(decodeTextBlock('cp1252', latin).text, 'Ação e coração');
});

test('abrir passagem usa a posição estimada como alternativa e protege o script injetado', () => {
  const script = openPassageScript('ação </script>', 233, 0.4);
  assert.match(script, /233,0\.4/);
  assert.ok(!script.includes('</script>'));
  assert.doesNotThrow(() => new Function(script));
});

test('PDF mantém a numeração real e ignora páginas sem camada de texto', async () => {
  async function* pages() {
    yield { page: 1, text: '' };
    yield { page: 2, text: 'A segunda página tem um trecho pesquisável.' };
  }
  const chunks = [];
  for await (const page of pdfSearchChunks(pages())) chunks.push(...page);
  assert.deepEqual(chunks, [{
    chapter: 2, page: 2, label: 'Página 2', start: 0, text: 'A segunda página tem um trecho pesquisável.',
  }]);
  assert.equal(supportsLibrarySearch('pdf'), true);
});

test('transporte PDF recompõe uma faixa em partes e só então entrega os bytes ao pdf.js', async () => {
  const received: { begin: number; bytes: Uint8Array }[] = [];
  class MockTransport {
    requestDataRange(_begin: number, _end: number) {}
    onDataRange(begin: number, bytes: Uint8Array) { received.push({ begin, bytes }); }
  }
  const transportFactory = new Function('pdfjsLib', PDF_RANGE_JS + ';return lumePdfTransport;')({ PDFDataRangeTransport: MockTransport });
  const size = PDF_RANGE_BYTES + 100;
  const book = Uint8Array.from({ length: size }, (_, i) => i % 251);
  const requests: number[][] = [];
  const bridge = transportFactory(size, (a: number, b: number) => requests.push([a, b]), PDF_RANGE_BYTES);
  const reads: number[][] = [];
  const source = { size, read: async (at: number, length: number) => {
    reads.push([at, length]);
    return book.subarray(at, at + length);
  }};
  bridge.options.range.requestDataRange(13, size);
  assert.deepEqual(requests, [[13, size]]);
  const window = { __lumeRange: bridge.receive };
  await sendPdfRange(source, 13, size, (script) => new Function('window', script)(window), () => true);
  assert.deepEqual(reads, [[13, PDF_RANGE_BYTES], [13 + PDF_RANGE_BYTES, 87]]);
  assert.deepEqual(received, [{ begin: 13, bytes: book.subarray(13) }]);
  assert.equal(validPdfRange(size, 0, size + 1), false);
  await assert.rejects(sendPdfRange(source, -1, size, () => {}, () => true));
});

test('a WebView do índice não precisa de arquivos externos e sua ponte compila', () => {
  const html = buildPdfExtractionDocument('/*pdfjs*/', '/*worker*/');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 3);
  assert.doesNotThrow(() => new Function(scripts[2][1]));
  assert.match(html, /connect-src 'none'/);
});
