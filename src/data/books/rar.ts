import type { ByteSource } from './zip';

/**
 * Leitor mínimo de RAR 4 (CBR). Só extrai arquivos *armazenados* (sem compressão RAR).
 * A maior parte dos CBR vem comprimida: aí o app pede para converter em CBZ.
 */

const SIG = [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07];

export interface RarEntry {
  name: string;
  method: number;
  packed: number;
  size: number;
  dataOffset: number;
}

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

export class RarFile {
  private constructor(
    private readonly src: ByteSource,
    readonly entries: Map<string, RarEntry>,
  ) {}

  static async open(src: ByteSource): Promise<RarFile> {
    const head = await src.read(0, 8);
    if (head.length < 7 || SIG.some((b, i) => head[i] !== b)) throw new Error('Arquivo RAR inválido.');
    if (head[6] === 1) throw new Error('Este CBR está em RAR5. Converta para CBZ para ler no Lume.');
    const entries = new Map<string, RarEntry>();
    let pos = head[6] === 0 ? 7 : 8;
    let guard = 0;
    while (pos + 7 < src.size && guard++ < 20000) {
      const hdr = await src.read(pos, Math.min(32, src.size - pos));
      if (hdr.length < 7) break;
      const type = hdr[2];
      const flags = u16(hdr, 3);
      const headerSize = u16(hdr, 5);
      if (headerSize < 7) break;
      if (type === 0x74) {
        const extra = flags & 0x100 ? 8 : 0;
        const full = await src.read(pos, headerSize);
        const pack = u32(full, 7) + (extra ? u32(full, 32) * 0x100000000 : 0);
        const size = u32(full, 11) + (extra ? u32(full, 36) * 0x100000000 : 0);
        const method = full[25];
        const nameSize = u16(full, 26);
        const nameAt = 32 + extra;
        const nameBytes = full.subarray(nameAt, nameAt + nameSize);
        const name = [...nameBytes].map((c) => String.fromCharCode(c)).join('').replace(/\\/g, '/');
        if (name && !(flags & 0xe0)) {
          entries.set(name, { name, method, packed: pack, size, dataOffset: pos + headerSize });
        }
        pos += headerSize + pack;
        continue;
      }
      const add = flags & 0x8000 ? u32(await src.read(pos + 7, 4), 0) : 0;
      pos += headerSize + add;
    }
    if (entries.size === 0) throw new Error('Nenhum arquivo neste CBR.');
    return new RarFile(src, entries);
  }

  async read(name: string): Promise<Uint8Array> {
    const ent = this.entries.get(name) ?? [...this.entries.values()].find((e) => e.name.toLowerCase() === name.toLowerCase());
    if (!ent) throw new Error(`Arquivo não encontrado no CBR: ${name}`);
    if (ent.method !== 0x30) {
      throw new Error('Este CBR usa compressão RAR. Converta para CBZ (zip) para ler no Lume.');
    }
    return this.src.read(ent.dataOffset, ent.size);
  }
}

export const rarImagePages = (rar: RarFile): string[] => {
  const img = /\.(jpe?g|png|webp|gif|avif)$/i;
  return [...rar.entries.keys()]
    .filter((n) => img.test(n) && !/(^|\/)(__MACOSX|\.)/.test(n) && !n.endsWith('/'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
};
