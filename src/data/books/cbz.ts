import type { ZipFile } from './zip';

const IMG = /\.(jpe?g|png|webp|gif|avif)$/i;

/** Ordem natural: "pg2" antes de "pg10". */
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Páginas do quadrinho (imagens do zip em ordem), sem lixo de sistema (__MACOSX, .DS_Store, Thumbs.db). */
export function cbzPages(zip: ZipFile): string[] {
  return comicPages(zip.entries.keys());
}

/** O mesmo para qualquer pacote de quadrinho (CBZ, CBR, CBT): os nomes dos arquivos de dentro. */
export function comicPages(names: Iterable<string>): string[] {
  return [...names].filter((n) => IMG.test(n) && !/(^|\/)(__MACOSX|\.)/.test(n) && !n.endsWith('/')).sort(natural);
}

export const imageMime = (name: string) => {
  const e = name.split('.').pop()?.toLowerCase();
  return e === 'png' ? 'image/png' : e === 'webp' ? 'image/webp' : e === 'gif' ? 'image/gif' : e === 'avif' ? 'image/avif' : 'image/jpeg';
};
