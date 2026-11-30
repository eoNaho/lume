import type { BookFormat } from '@/domain/types';

/**
 * Descobre o formato de um arquivo que veio de fora ("Abrir com..." de outro app). O nome nem sempre ajuda:
 * no Android um `content://` costuma ter nome opaco ("1234"). Por isso a extensão manda quando é conhecida
 * e, sem ela, olhamos os primeiros bytes do arquivo.
 */

export interface Sniffed {
  format: BookFormat;
  ext: 'epub' | 'pdf' | 'cbz' | 'cbr' | 'txt';
}

const EXT: Record<string, Sniffed> = {
  epub: { format: 'epub', ext: 'epub' },
  pdf: { format: 'pdf', ext: 'pdf' },
  cbz: { format: 'cbz', ext: 'cbz' },
  cbr: { format: 'cbz', ext: 'cbr' },
  txt: { format: 'txt', ext: 'txt' },
};

export const extensionOf = (name: string) => (name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '');

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** `head` = primeiros bytes do arquivo (uns 100 bastam). Devolve `null` se não parecer um formato suportado. */
export function sniffFormat(name: string, head: Uint8Array): Sniffed | null {
  const known = EXT[extensionOf(name)];
  if (known) return known;
  if (ascii(head, 0, 5) === '%PDF-') return EXT.pdf;
  if (ascii(head, 0, 4) === 'Rar!') return EXT.cbr;
  if (head[0] === 0x50 && head[1] === 0x4b) {
    // EPUB guarda "mimetype" como primeira entrada, sem compressão, logo depois do cabeçalho local do zip
    return ascii(head, 30, 100).includes('application/epub+zip') ? EXT.epub : EXT.cbz;
  }
  return null;
}

/** Último trecho decodificado de um caminho/URI, sem query. `content://x/y/Meu%20Livro.epub` → `Meu Livro.epub`. */
export function nameFromUri(uri: string): string {
  const clean = uri.split(/[?#]/)[0];
  const last = clean.split('/').filter(Boolean).pop() ?? '';
  try {
    // o SAF do Android codifica o caminho inteiro num segmento só: "primary%3ADownload%2Flivro.epub"
    return decodeURIComponent(last).split(/[/:]/).filter(Boolean).pop() ?? '';
  } catch {
    return last;
  }
}
