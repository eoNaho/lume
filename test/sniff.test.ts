import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nameFromUri, sniffFormat } from '../src/data/books/sniff';

const bytes = (s: string) => Uint8Array.from(Buffer.from(s, 'latin1'));
const zipHead = (first: string) => bytes('PK\x03\x04' + '\0'.repeat(26) + first);

test('a extensão conhecida manda', () => {
  assert.deepEqual(sniffFormat('Livro.EPUB', bytes('')), { format: 'epub', ext: 'epub' });
  assert.deepEqual(sniffFormat('hq.cbr', bytes('')), { format: 'cbz', ext: 'cbr' });
});

test('sem extensão, detecta pelo conteúdo', () => {
  assert.equal(sniffFormat('1234', bytes('%PDF-1.7\n'))?.ext, 'pdf');
  assert.equal(sniffFormat('1234', bytes('Rar!\x1a\x07'))?.ext, 'cbr');
  assert.equal(sniffFormat('1234', zipHead('mimetypeapplication/epub+zip'))?.ext, 'epub');
  assert.equal(sniffFormat('1234', zipHead('001.jpg'))?.ext, 'cbz');
});

test('arquivo desconhecido devolve null', () => {
  assert.equal(sniffFormat('nota.docx', bytes('olá')), null);
  assert.deepEqual(sniffFormat('nota.txt', bytes('olá')), { format: 'txt', ext: 'txt' });
  assert.equal(sniffFormat('1234', bytes('MZ\x90\0')), null);
});

test('nameFromUri', () => {
  assert.equal(nameFromUri('file:///sdcard/Download/Meu%20Livro.epub'), 'Meu Livro.epub');
  assert.equal(nameFromUri('content://x/document/primary%3ADownload%2Flivro.pdf'), 'livro.pdf');
  assert.equal(nameFromUri('content://media/external/file/1234?x=1'), '1234');
});
