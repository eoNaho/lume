import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeText, estimateTxtPages, textToHtml } from '../src/data/books/txt';

const u8 = (...n: number[]) => Uint8Array.from(n);
const utf8 = (s: string) => Uint8Array.from(Buffer.from(s, 'utf8'));

test('UTF-8 com acento, emoji e BOM', () => {
  assert.equal(decodeText(utf8('ação, coração 📚')), 'ação, coração 📚');
  assert.equal(decodeText(Uint8Array.from([0xef, 0xbb, 0xbf, ...utf8('olá')])), 'olá');
});

test('arquivo salvo em Windows-1252 (não é UTF-8 válido) ainda sai legível', () => {
  // "ação “x”" em cp1252: ç=E7, ã=E3, aspas curvas=93/94
  assert.equal(decodeText(u8(0x61, 0xe7, 0xe3, 0x6f, 0x20, 0x93, 0x78, 0x94)), 'ação “x”');
});

test('UTF-16 com BOM, nos dois sentidos', () => {
  assert.equal(decodeText(u8(0xff, 0xfe, 0x6f, 0x00, 0x6c, 0x00, 0xe1, 0x00)), 'olá');
  assert.equal(decodeText(u8(0xfe, 0xff, 0x00, 0x6f, 0x00, 0x6c, 0x00, 0xe1)), 'olá');
});

test('sequência UTF-8 cortada no fim cai no fallback em vez de quebrar', () => {
  assert.doesNotThrow(() => decodeText(u8(0x61, 0xe3)));
  assert.equal(decodeText(u8(0x61, 0xe3)), 'aã');
});

test('arquivo vazio', () => {
  assert.equal(decodeText(new Uint8Array()), '');
});

test('texto quebrado em colunas tem as linhas emendadas', () => {
  const line = 'x'.repeat(68);
  const html = textToHtml(`${line}\n${line}\n${line}\n\n${line}\n${line}`);
  assert.equal(html, `<p>${line} ${line} ${line}</p>\n<p>${line} ${line}</p>`);
});

test('poema com linhas curtas mantém as quebras', () => {
  assert.equal(textToHtml('Verso um\nVerso dois\n\nOutra estrofe'), '<p>Verso um<br>Verso dois</p>\n<p>Outra estrofe</p>');
});

test('escapa HTML e aceita CRLF', () => {
  assert.equal(textToHtml('a < b & c > d\r\n\r\nfim'), '<p>a &lt; b &amp; c &gt; d</p>\n<p>fim</p>');
});

test('texto vazio não gera parágrafos', () => {
  assert.equal(textToHtml('  \n \n'), '');
});

test('estimativa de páginas nunca é zero', () => {
  assert.equal(estimateTxtPages(0), 1);
  assert.equal(estimateTxtPages(1800), 1);
  assert.equal(estimateTxtPages(1801), 2);
});
