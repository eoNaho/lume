import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cbzPages } from '../src/data/books/cbz';
import { estimatePages, parseEpub, resolvePath, spineWeights } from '../src/data/books/epub';
import { ZipFile, type ByteSource } from '../src/data/books/zip';

import { strToU8, zipSync, type Zippable } from 'fflate';

const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
const zipOf = (files: Zippable): ByteSource => {
  const buf = zipSync(files);
  return { size: buf.length, read: async (o, l) => new Uint8Array(buf.subarray(o, o + l)) };
};
const CONTAINER = '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';

const FIXTURES: Record<string, () => ByteSource> = {
  simple: () =>
    zipOf({
      mimetype: [strToU8('application/epub+zip'), { level: 0 }],
      'META-INF/container.xml': strToU8(CONTAINER),
      'OEBPS/content.opf': strToU8(
        '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Caf&#233; &amp; Cia</dc:title><dc:creator opf:role="aut">Ana Souza</dc:creator><dc:language>pt-BR</dc:language><meta name="cover" content="cov"/></metadata><manifest><item id="c1" href="text/c1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/c2.xhtml" media-type="application/xhtml+xml"/><item id="cov" href="img/capa.png" media-type="image/png"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/></manifest><spine toc="ncx"><itemref idref="c1"/><itemref idref="c2"/></spine></package>',
      ),
      'OEBPS/text/c1.xhtml': strToU8('<html><body><h1>Um</h1><p>' + 'palavra '.repeat(500) + '</p></body></html>'),
      'OEBPS/text/c2.xhtml': strToU8('<html><body><h1>Dois</h1></body></html>'),
      'OEBPS/img/capa.png': PNG,
    }),
  rich: () =>
    zipOf({
      'META-INF/container.xml': strToU8(CONTAINER),
      'OEBPS/content.opf': strToU8('<package><metadata><dc:title>Rico</dc:title></metadata><manifest><item id="c1" href="t/c1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>'),
      'OEBPS/t/c1.xhtml': strToU8(
        '<html><head><link rel="stylesheet" href="../s.css"/><style>@font-face{font-family:X;src:url(f.ttf)}</style></head><body onload="x()"><script>alert(1)</script><h1>Título</h1><p onclick="y()">Primeira frase. A segunda frase está aqui.</p><img src="../i/a.png" alt="a"/></body></html>',
      ),
      'OEBPS/s.css': strToU8('@import url(x.css); .dest{color:red;background:url(bg.png)} @font-face{font-family:Y;src:url(y.ttf)}'),
      'OEBPS/i/a.png': PNG,
    }),
  cbz: () =>
    zipOf({
      'pg10.jpg': PNG,
      'pg2.jpg': [PNG, { level: 0 }],
      'pg1.png': PNG,
      '__MACOSX/._pg1.png': PNG,
      'Thumbs.db': strToU8('x'),
      'sub/pg3.webp': PNG,
    }),
};
const src = (name: string): ByteSource => FIXTURES[name]();

test('EPUB: título com entidades, autor, espinha, capa e peso', async () => {
  const zip = await ZipFile.open(src('simple'));
  const pkg = await parseEpub(zip);
  assert.equal(pkg.title, 'Café & Cia');
  assert.equal(pkg.author, 'Ana Souza');
  assert.equal(pkg.language, 'pt-BR');
  assert.deepEqual(pkg.spine.map((s) => s.path), ['OEBPS/text/c1.xhtml', 'OEBPS/text/c2.xhtml']);
  assert.equal(pkg.coverPath, 'OEBPS/img/capa.png');
  const cover = await zip.read(pkg.coverPath!);
  assert.equal(cover[1], 0x50); // "PNG"
  const w = spineWeights(zip, pkg);
  assert.ok(w[0] > w[1]);
  assert.ok(estimatePages(w) >= 1);
  assert.match(await zip.readText(pkg.spine[0].path), /<h1>Um<\/h1>/);
});

test('CBZ: ordem natural e sem lixo; lê armazenado e comprimido', async () => {
  const zip = await ZipFile.open(src('cbz'));
  assert.deepEqual(cbzPages(zip), ['pg1.png', 'pg2.jpg', 'pg10.jpg', 'sub/pg3.webp'].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
  assert.equal((await zip.read('pg2.jpg')).length, (await zip.read('pg10.jpg')).length);
});

test('caminhos relativos do EPUB', () => {
  assert.equal(resolvePath('OEBPS/text/c1.xhtml', '../img/a%20b.png'), 'OEBPS/img/a b.png');
  assert.equal(resolvePath('OEBPS/text/c1.xhtml', 'c2.xhtml#x'), 'OEBPS/text/c2.xhtml');
  assert.equal(resolvePath('a/b.xhtml', '/z.css'), 'z.css');
});

test('zip inválido dá erro claro', async () => {
  await assert.rejects(ZipFile.open({ size: 10, read: async () => new Uint8Array(10) }), /inválido/);
});

import { renderChapter } from '../src/data/books/epubRender';
import { bytesToBase64 } from '../src/data/books/base64';

test('base64 igual ao do Node, com todos os tamanhos de resto', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 100, 24577]) {
    const b = new Uint8Array(n).map((_, i) => (i * 37 + 11) & 255);
    assert.equal(bytesToBase64(b), Buffer.from(b).toString('base64'));
  }
});

test('capítulo renderizado: imagem e CSS embutidos, script removido, tema aplicado', async () => {
  const zip = await ZipFile.open(src('rich'));
  const pkg = await parseEpub(zip);
  const html = await renderChapter(
    zip,
    pkg,
    0,
    { theme: { bg: '#000000', fg: '#E9E2D6', sub: '#888', highlight: '#C8372D55' }, fontFamily: 'serif', fontSize: 20 },
    { ratio: 0.5, highlights: ['segunda frase'] },
  );
  assert.match(html, /<img[^>]+src="data:image\/png;base64,/);
  assert.doesNotMatch(html, /alert\(1\)/);
  assert.doesNotMatch(html, /onclick/);
  assert.match(html, /\.dest\{/); // CSS do livro embutido
  assert.doesNotMatch(html, /@font-face/);
  assert.match(html, /background:#000000!important/);
  assert.match(html, /"hl":\["segunda frase"\]/);
});

import { notesToMarkdown, safeFileName } from '../src/modules/notes/markdown';

test('notas em Markdown: ordem por página, citação multilinha, nota própria', () => {
  const md = notesToMarkdown({ title: 'Maré Baixa', author: 'Helena Viana' }, [
    { id: '2', bookId: 'b', kind: 'note', quote: '', text: 'Lembra o cap. 1', page: 40, createdAt: Date.UTC(2026, 10, 2, 12) },
    { id: '1', bookId: 'b', kind: 'highlight', quote: 'Linha um\nLinha dois', page: 12, createdAt: Date.UTC(2026, 10, 1, 12) },
  ] as any);
  assert.match(md, /^# Maré Baixa\n\*Helena Viana\*\n2 notas/);
  assert.ok(md.indexOf('Linha um') < md.indexOf('Lembra'));
  assert.match(md, /> Linha um\n> Linha dois/);
  assert.match(md, /— grifo, pág. 12, 2026-11-01/);
  assert.equal(safeFileName('Maré & Cia!'), 'mare-cia');
});

import { planReminders } from '../src/modules/reminder/plan';

test('lembrete: 7 dias, pula hoje se já passou da hora ou a meta foi batida', () => {
  const now = new Date(2026, 10, 29, 17, 0); // 17:00
  const base = { now, hour: 20, minute: 0 };
  assert.equal(planReminders({ ...base, doneToday: false }).length, 7);
  assert.equal(planReminders({ ...base, doneToday: true }).length, 6);
  assert.equal(planReminders({ now, hour: 8, minute: 0, doneToday: false }).length, 6); // 8h de hoje já passou
  assert.equal(planReminders({ ...base, doneToday: false })[0].getDate(), 29);
});
