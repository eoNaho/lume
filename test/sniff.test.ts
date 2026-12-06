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

test('áudio: pela extensão e pelo conteúdo', () => {
  assert.deepEqual(sniffFormat('livro.M4B', bytes('')), { format: 'audio', ext: 'm4b' });
  assert.equal(sniffFormat('1234', bytes('\0\0\0 ftypM4B \0\0'))?.ext, 'm4b');
  assert.equal(sniffFormat('1234', bytes('\0\0\0 ftypM4A \0\0'))?.ext, 'm4a');
  assert.equal(sniffFormat('1234', bytes('ID3\x03\0'))?.ext, 'mp3');
  assert.equal(sniffFormat('1234', bytes('\xff\xfb\x90\0'))?.ext, 'mp3');
  assert.equal(sniffFormat('1234', bytes('OggS' + '\0'.repeat(24) + 'OpusHead'))?.ext, 'opus');
  assert.equal(sniffFormat('1234', bytes('OggS' + '\0'.repeat(24) + '\x01vorbis'))?.ext, 'ogg');
  assert.equal(sniffFormat('1234', bytes('fLaC'))?.ext, 'flac');
  assert.equal(sniffFormat('1234', bytes('RIFF\0\0\0\0WAVEfmt '))?.format, 'audio');
});

test('CB7: pela extensão e pelo magic do 7z', () => {
  assert.deepEqual(sniffFormat('gibi.CB7', bytes('')), { format: 'cbz', ext: 'cb7' });
  const head = new Uint8Array([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, 0, 0]);
  assert.deepEqual(sniffFormat('1234', head), { format: 'cbz', ext: 'cb7' });
});

test('CBT: pela extensão e pelo cabeçalho do TAR', () => {
  assert.deepEqual(sniffFormat('gibi.CBT', bytes('')), { format: 'cbz', ext: 'cbt' });
  const head = new Uint8Array(600);
  head.set(Buffer.from('ustar', 'latin1'), 257);
  assert.deepEqual(sniffFormat('1234', head), { format: 'cbz', ext: 'cbt' });
});

test('arquivo desconhecido devolve null', () => {
  assert.equal(sniffFormat('nota.docx', bytes('olá')), null);
  assert.deepEqual(sniffFormat('nota.txt', bytes('olá')), { format: 'txt', ext: 'txt' });
  assert.equal(sniffFormat('1234', bytes('MZ\x90\0')), null);
});

test('MOBI/AZW: entram como EPUB, pelo nome e pelo conteúdo', () => {
  assert.deepEqual(sniffFormat('livro.mobi', bytes('')), { format: 'epub', ext: 'epub', mobi: true });
  assert.deepEqual(sniffFormat('livro.AZW3', bytes('')), { format: 'epub', ext: 'epub', mobi: true });
  const head = new Uint8Array(100);
  head.set(bytes('main'), 0);
  head.set(bytes('BOOKMOBI'), 60);
  assert.deepEqual(sniffFormat('1234', head), { format: 'epub', ext: 'epub', mobi: true });
});

test('nameFromUri', () => {
  assert.equal(nameFromUri('file:///sdcard/Download/Meu%20Livro.epub'), 'Meu Livro.epub');
  assert.equal(nameFromUri('content://x/document/primary%3ADownload%2Flivro.pdf'), 'livro.pdf');
  assert.equal(nameFromUri('content://media/external/file/1234?x=1'), '1234');
});
