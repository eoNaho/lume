import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePdfInfo } from '../src/data/books/pdfInfo';

const bytes = (s: string) => Uint8Array.from(Buffer.from(s, 'latin1'));
const EMPTY = new Uint8Array();

test('pdf: título, autor e páginas em texto simples', () => {
  const tail = bytes('<< /Type /Pages /Kids [3 0 R] /Count 212 >>\n<< /Title (Dom Casmurro) /Author (Machado de Assis) >>');
  assert.deepEqual(parsePdfInfo(EMPTY, tail), { title: 'Dom Casmurro', author: 'Machado de Assis', pages: 212 });
});

test('pdf: escapes, octal (PDFDocEncoding) e parênteses balanceados no título', () => {
  const info = parsePdfInfo(bytes('<< /Title (Caf\\351 \\(com\\) crase) /Author (A\\\\B) >>'), EMPTY);
  assert.equal(info.title, 'Café (com) crase');
  assert.equal(info.author, 'A\\B');
});

test('pdf: UTF-16 em hexadecimal e em literal com BOM', () => {
  assert.equal(parsePdfInfo(bytes('/Title <FEFF00430061006600E9>'), EMPTY).title, 'Café');
  assert.equal(parsePdfInfo(bytes('/Author (þÿ\u0000A\u0000n\u0000a)'), EMPTY).author, 'Ana');
});

test('pdf: título genérico é descartado e o maior /Count vence', () => {
  const info = parsePdfInfo(bytes('/Title (Microsoft Word - rascunho.docx)'), bytes('/Type /Pages /Count 3 ... /Type /Pages /Count 40'));
  assert.equal(info.title, undefined);
  assert.equal(info.pages, 40);
  assert.deepEqual(parsePdfInfo(EMPTY, EMPTY), { title: undefined, author: undefined, pages: undefined });
});
