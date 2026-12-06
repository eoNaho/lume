import type { BookFormat } from '@/domain/types';
import { looksLikeMobi } from './mobi';
import { looksLikeTar } from './tar';

/**
 * Descobre o formato de um arquivo que veio de fora ("Abrir com..." de outro app). O nome nem sempre ajuda:
 * no Android um `content://` costuma ter nome opaco ("1234"). Por isso a extensão manda quando é conhecida
 * e, sem ela, olhamos os primeiros bytes do arquivo.
 */

export interface Sniffed {
  format: BookFormat;
  /** Extensão com que o arquivo é guardado. */
  ext: string;
  /** O conteúdo é MOBI/AZW: na importação ele vira EPUB antes de entrar na estante. */
  mobi?: boolean;
}

const EXT: Record<string, Sniffed> = {
  epub: { format: 'epub', ext: 'epub' },
  pdf: { format: 'pdf', ext: 'pdf' },
  cbz: { format: 'cbz', ext: 'cbz' },
  cbr: { format: 'cbz', ext: 'cbr' },
  cbt: { format: 'cbz', ext: 'cbt' },
  cb7: { format: 'cbz', ext: 'cb7' },
  txt: { format: 'txt', ext: 'txt' },
  // MOBI/AZW viram EPUB na importação (conversão no aparelho); o nome guardado já sai com .epub
  mobi: { format: 'epub', ext: 'epub', mobi: true },
  azw: { format: 'epub', ext: 'epub', mobi: true },
  azw3: { format: 'epub', ext: 'epub', mobi: true },
  prc: { format: 'epub', ext: 'epub', mobi: true },
  ...Object.fromEntries(['m4b', 'm4a', 'mp3', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav'].map((ext) => [ext, { format: 'audio' as const, ext }])),
};

export const extensionOf = (name: string) => (name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '');

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** `head` = primeiros bytes do arquivo (uns 100 bastam). Devolve `null` se não parecer um formato suportado. */
export function sniffFormat(name: string, head: Uint8Array): Sniffed | null {
  const known = EXT[extensionOf(name)];
  if (known) return known;
  if (ascii(head, 0, 5) === '%PDF-') return EXT.pdf;
  if (ascii(head, 0, 4) === 'Rar!') return EXT.cbr;
  if (head[0] === 0x37 && head[1] === 0x7a && head[2] === 0xbc && head[3] === 0xaf && head[4] === 0x27 && head[5] === 0x1c) {
    return EXT.cb7;
  }
  if (looksLikeTar(head)) return EXT.cbt;
  if (looksLikeMobi(head)) return { ...EXT.mobi, mobi: true };
  // áudio: MP4 (ftyp M4B/M4A), MP3 (ID3 ou quadro MPEG), Ogg, FLAC e WAV
  if (ascii(head, 4, 8) === 'ftyp') return /^M4B/.test(ascii(head, 8, 12)) ? EXT.m4b : EXT.m4a;
  if (ascii(head, 0, 3) === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return EXT.mp3;
  if (ascii(head, 0, 4) === 'OggS') return ascii(head, 28, 36) === 'OpusHead' ? EXT.opus : EXT.ogg;
  if (ascii(head, 0, 4) === 'fLaC') return EXT.flac;
  if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WAVE') return EXT.wav;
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
