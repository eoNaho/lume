import { zipSync, type Zippable } from 'fflate';
import { createExtractorFromData } from 'node-unrar-js';

/**
 * CBR (quadrinho em RAR) → CBZ (zip). O app não descompacta RAR (o formato é proprietário e a maioria dos CBR
 * vem comprimida, inclusive em RAR5); o servidor usa o unRAR (node-unrar-js, WebAssembly) e devolve um zip
 * sem compressão (as imagens já são comprimidas), que o app lê como qualquer CBZ.
 */

/** Teto do que o RAR pode descompactar (protege contra "bomba de descompactação"). */
export const MAX_UNPACKED = 1024 * 1024 * 1024;
export const MAX_FILES = 20_000;

export type CbrErrorCode = 'not_rar' | 'encrypted' | 'too_big' | 'empty' | 'broken';

export class CbrError extends Error {
  constructor(
    readonly code: CbrErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const isRar = (b: Uint8Array) => b.length >= 7 && b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72 && b[3] === 0x21 && b[4] === 0x1a && b[5] === 0x07;

/** Nome seguro dentro do zip: barras normais, sem caminho absoluto nem "..". */
const safeName = (name: string) =>
  name
    .replace(/\\/g, '/')
    .split('/')
    .filter((p) => p && p !== '.' && p !== '..')
    .join('/');

export async function cbrToCbz(data: Uint8Array): Promise<{ zip: Uint8Array; files: number }> {
  if (!isRar(data)) throw new CbrError('not_rar', 'O arquivo não é um CBR (RAR).');
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  let extractor;
  try {
    extractor = await createExtractorFromData({ data: buffer });
  } catch (e) {
    throw wrap(e);
  }

  let total = 0;
  let count = 0;
  try {
    for (const h of extractor.getFileList().fileHeaders) {
      if (h.flags.encrypted) throw new CbrError('encrypted', 'Este CBR tem senha: não dá para converter.');
      if (h.flags.directory) continue;
      total += h.unpSize;
      count++;
      if (total > MAX_UNPACKED) throw new CbrError('too_big', 'Este CBR descompactado passa de 1 GB.');
      if (count > MAX_FILES) throw new CbrError('too_big', 'Este CBR tem arquivos demais.');
    }
  } catch (e) {
    throw wrap(e);
  }
  if (count === 0) throw new CbrError('empty', 'Este CBR está vazio.');

  const out: Zippable = {};
  let files = 0;
  try {
    for (const f of extractor.extract().files) {
      if (f.fileHeader.flags.directory || !f.extraction) continue;
      const name = safeName(f.fileHeader.name);
      if (!name) continue;
      out[name] = [f.extraction, { level: 0 }];
      files++;
    }
  } catch (e) {
    throw wrap(e);
  }
  if (files === 0) throw new CbrError('empty', 'Este CBR está vazio.');
  return { zip: zipSync(out), files };
}

function wrap(e: unknown): CbrError {
  if (e instanceof CbrError) return e;
  const msg = e instanceof Error ? e.message : String(e);
  if (/password|encrypt/i.test(msg)) return new CbrError('encrypted', 'Este CBR tem senha: não dá para converter.');
  return new CbrError('broken', 'Este CBR está corrompido ou incompleto.');
}
