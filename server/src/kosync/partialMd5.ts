import { createHash } from 'node:crypto';
import fs from 'node:fs';

/**
 * Identificador de documento do KOReader ("partial MD5", o padrão do plugin de sincronização).
 * O KOReader lê 1 KB em 12 posições: 0 e depois 1024 << 2i (1 KB, 4 KB, 16 KB ... 1 GB), parando no fim do arquivo,
 * e tira o MD5 do que leu. No LuaJIT, `bit.lshift(1024, -2)` dá 0, por isso a primeira posição é o início.
 * Reproduzir exatamente esta conta é o que permite reconhecer o mesmo livro nos dois lados.
 */
export function partialMd5(read: (offset: number, length: number) => Buffer | null): string {
  const md5 = createHash('md5');
  const step = 1024;
  for (let i = -1; i <= 10; i++) {
    const offset = i < 0 ? 0 : step * 4 ** i;
    const chunk = read(offset, 1024);
    if (!chunk || chunk.length === 0) break;
    md5.update(chunk);
  }
  return md5.digest('hex');
}

export function partialMd5OfBuffer(buf: Buffer): string {
  return partialMd5((offset, length) => (offset < buf.length ? buf.subarray(offset, offset + length) : null));
}

export function partialMd5OfFile(file: string): string {
  const fd = fs.openSync(file, 'r');
  try {
    return partialMd5((offset, length) => {
      const out = Buffer.alloc(length);
      const n = fs.readSync(fd, out, 0, length, offset);
      return n > 0 ? out.subarray(0, n) : null;
    });
  } finally {
    fs.closeSync(fd);
  }
}
