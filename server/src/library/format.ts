/**
 * Descobre o formato de um livro pelo CONTEÚDO (os primeiros bytes), não pelo nome nem pelo Content-Type que
 * a fonte declarou: uma fonte (ou um link) pode entregar uma página HTML ou outra coisa no lugar do livro.
 */

export type BookFormat = 'epub' | 'pdf' | 'cbz';

export const MIME: Record<BookFormat, string> = {
  epub: 'application/epub+zip',
  pdf: 'application/pdf',
  cbz: 'application/vnd.comicbook+zip',
};

export const EXT: Record<BookFormat, string> = { epub: '.epub', pdf: '.pdf', cbz: '.cbz' };

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);

/**
 * `head`: os primeiros bytes do arquivo (uns 1 KB bastam). `hint`: o formato que a fonte anunciou; um zip só
 * vira CBZ se foi anunciado como tal, porque por dentro um zip qualquer não se distingue de um CBZ.
 */
export function detectFormat(head: Uint8Array, hint?: BookFormat): BookFormat | null {
  if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'; // %PDF-
  if (startsWith(head, ZIP)) {
    // EPUB: o primeiro arquivo do zip é "mimetype" com o texto application/epub+zip, sem compressão
    const text = Buffer.from(head.subarray(30, 90)).toString('latin1');
    if (text.startsWith('mimetype') && text.includes('application/epub+zip')) return 'epub';
    return hint === 'cbz' ? 'cbz' : null;
  }
  return null;
}

/** Nome seguro para guardar/entregar o arquivo: sem caminho, sem caracteres de controle, com a extensão certa. */
export function safeFilename(title: string, format: BookFormat): string {
  const base = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w\s.-]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/\.+/g, '.')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 80);
  return `${base || 'livro'}${EXT[format]}`;
}
