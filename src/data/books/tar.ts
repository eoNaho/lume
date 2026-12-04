import type { ByteSource } from './zip';

/**
 * Leitor de TAR (quadrinho CBT). Lê só os cabeçalhos de 512 bytes para listar os arquivos e, depois, cada
 * arquivo pedido por intervalo, sem carregar o TAR inteiro. Entende ustar (prefixo de pasta), nomes longos
 * do GNU (`L`) e cabeçalhos estendidos do POSIX (`x`, com `path=`). Puro: testado em Node.
 */

export interface TarEntry {
  name: string;
  offset: number;
  size: number;
}

const BLOCK = 512;
const MAX_ENTRIES = 20_000;

const ascii = (b: Uint8Array, from: number, len: number) => {
  let s = '';
  for (let i = from; i < from + len && b[i] !== 0; i++) s += String.fromCharCode(b[i]);
  return s;
};
const utf8 = (b: Uint8Array) => new TextDecoder('utf-8').decode(b).replace(/\0+$/, '');
/** Campo de texto do cabeçalho (nome, prefixo): bytes em UTF-8 até o primeiro zero. */
const field = (b: Uint8Array, from: number, len: number) => {
  const end = b.subarray(from, from + len).indexOf(0);
  return utf8(b.subarray(from, end < 0 ? from + len : from + end));
};

/** Número em octal (tamanho); o formato base-256 do GNU (primeiro byte 0x80) também. */
function octal(b: Uint8Array, from: number, len: number): number {
  if (b[from] & 0x80) {
    let n = 0;
    for (let i = from + 1; i < from + len; i++) n = n * 256 + b[i];
    return n;
  }
  const s = ascii(b, from, len).trim();
  return s ? parseInt(s, 8) : 0;
}

/** Cabeçalho todo zerado: fim do arquivo. */
const isZero = (b: Uint8Array) => b.every((x) => x === 0);

/** Soma de verificação do cabeçalho (o campo dela conta como espaços). */
function checksumOk(h: Uint8Array): boolean {
  const expected = octal(h, 148, 8);
  let sum = 0;
  for (let i = 0; i < BLOCK; i++) sum += i >= 148 && i < 156 ? 32 : h[i];
  return sum === expected;
}

/** É TAR? (ustar na posição 257, ou um primeiro cabeçalho com soma de verificação válida). */
export function looksLikeTar(head: Uint8Array): boolean {
  if (head.length >= 262 && ascii(head, 257, 5) === 'ustar') return true;
  return head.length >= BLOCK && !isZero(head.subarray(0, BLOCK)) && checksumOk(head.subarray(0, BLOCK));
}

export class TarFile {
  private constructor(
    private readonly src: ByteSource,
    readonly entries: Map<string, TarEntry>,
  ) {}

  static async open(src: ByteSource): Promise<TarFile> {
    const entries = new Map<string, TarEntry>();
    let at = 0;
    let longName: string | null = null;
    while (at + BLOCK <= src.size && entries.size < MAX_ENTRIES) {
      const h = await src.read(at, BLOCK);
      if (h.length < BLOCK || isZero(h)) break;
      if (!checksumOk(h)) {
        if (at === 0) throw new Error('Arquivo TAR inválido.');
        break;
      }
      const size = octal(h, 124, 12);
      const type = String.fromCharCode(h[156] || 48); // '\0' antigo = arquivo comum
      const dataAt = at + BLOCK;
      const next = dataAt + Math.ceil(size / BLOCK) * BLOCK;
      if (type === 'L' || type === 'x') {
        // o próximo cabeçalho usa este nome longo
        const body = await src.read(dataAt, Math.min(size, 64 * 1024));
        if (type === 'L') longName = utf8(body);
        else longName = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(utf8(body))?.[1] ?? longName;
      } else {
        const prefix = ascii(h, 257, 6) === 'ustar' ? field(h, 345, 155) : '';
        const name = longName ?? (prefix ? `${prefix}/${field(h, 0, 100)}` : field(h, 0, 100));
        longName = null;
        if ((type === '0' || type === '7') && name && !name.endsWith('/')) entries.set(name, { name, offset: dataAt, size });
      }
      at = next;
    }
    if (entries.size === 0) throw new Error('Nenhum arquivo neste CBT.');
    return new TarFile(src, entries);
  }

  async read(name: string): Promise<Uint8Array> {
    const ent = this.entries.get(name) ?? [...this.entries.values()].find((e) => e.name.toLowerCase() === name.toLowerCase());
    if (!ent) throw new Error(`Arquivo não encontrado no CBT: ${name}`);
    return this.src.read(ent.offset, ent.size);
  }
}
