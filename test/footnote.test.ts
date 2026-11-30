import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractAnchorText } from '../src/data/books/footnote';
import { RarFile } from '../src/data/books/rar';
import { pdfCropBox } from '../src/data/books/pdfCrop';

test('nota de rodapé: pega o texto do elemento com id, sem tags', () => {
  const html = '<p>ver <a href="#n1">1</a></p><aside id="n1"><p>Fonte: <em>Livro</em>.</p></aside>';
  assert.equal(extractAnchorText(html, 'n1'), 'Fonte: Livro .');
  assert.equal(extractAnchorText(html, 'não'), null);
});

test('RAR5 é recusado com mensagem clara', async () => {
  const buf = Uint8Array.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00]);
  await assert.rejects(
    RarFile.open({ size: buf.length, read: async (o, l) => buf.subarray(o, o + l) }),
    /RAR5/,
  );
});

test('recorte de PDF usa a caixa do texto, não a página inteira', () => {
  const box = pdfCropBox(
    [{ transform: [10, 0, 0, 10, 80, 200], width: 120, str: 'Olá' }],
    400,
    600,
    10,
  );
  assert.ok(box.w < 400);
  assert.ok(box.x >= 70);
});
