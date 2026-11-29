import { inflateSync, strFromU8 } from 'fflate';

/**
 * Leitor de zip que NÃO carrega o arquivo inteiro: lê o índice no fim e depois só os trechos pedidos.
 * Importa para CBZ de centenas de MB. Não suporta zip64 nem criptografia (raros em EPUB/CBZ).
 */

export interface ByteSource {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

export class ZipFile {
  private constructor(
    private readonly src: ByteSource,
    readonly entries: Map<string, ZipEntry>,
  ) {}

  static async open(src: ByteSource): Promise<ZipFile> {
    const tailLen = Math.min(src.size, 22 + 0xffff);
    const tail = await src.read(src.size - tailLen, tailLen);
    let e = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (u32(tail, i) === 0x06054b50) {
        e = i;
        break;
      }
    }
    if (e < 0) throw new Error('Arquivo zip inválido (sem diretório central).');
    const count = u16(tail, e + 10);
    const cdSize = u32(tail, e + 12);
    const cdOffset = u32(tail, e + 16);
    if (count === 0xffff || cdOffset === 0xffffffff) throw new Error('Zip64 não é suportado.');

    const cd = await src.read(cdOffset, cdSize);
    const entries = new Map<string, ZipEntry>();
    let p = 0;
    for (let i = 0; i < count && p + 46 <= cd.length; i++) {
      if (u32(cd, p) !== 0x02014b50) throw new Error('Diretório central do zip corrompido.');
      const flags = u16(cd, p + 8);
      const nameLen = u16(cd, p + 28);
      const extraLen = u16(cd, p + 30);
      const commentLen = u16(cd, p + 32);
      if (flags & 1) throw new Error('Zip criptografado não é suportado.');
      const raw = cd.subarray(p + 46, p + 46 + nameLen);
      const name = strFromU8(raw);
      entries.set(name, {
        name,
        method: u16(cd, p + 10),
        compressedSize: u32(cd, p + 20),
        size: u32(cd, p + 24),
        localOffset: u32(cd, p + 42),
      });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return new ZipFile(src, entries);
  }

  has(name: string) {
    return this.entries.has(name);
  }

  /** Procura ignorando maiúsculas e `./` (EPUBs mal feitos). */
  find(name: string): ZipEntry | undefined {
    const direct = this.entries.get(name);
    if (direct) return direct;
    const want = name.toLowerCase();
    for (const [k, v] of this.entries) if (k.toLowerCase() === want) return v;
    return undefined;
  }

  async read(entry: ZipEntry | string): Promise<Uint8Array> {
    const ent = typeof entry === 'string' ? this.find(entry) : entry;
    if (!ent) throw new Error(`Arquivo não encontrado no zip: ${String(entry)}`);
    const head = await this.src.read(ent.localOffset, 30);
    if (u32(head, 0) !== 0x04034b50) throw new Error('Cabeçalho local do zip inválido.');
    const start = ent.localOffset + 30 + u16(head, 26) + u16(head, 28);
    const data = await this.src.read(start, ent.compressedSize);
    if (ent.method === 0) return data;
    if (ent.method === 8) return inflateSync(data, { out: new Uint8Array(ent.size) });
    throw new Error(`Compressão de zip não suportada (${ent.method}).`);
  }

  async readText(entry: ZipEntry | string): Promise<string> {
    return strFromU8(await this.read(entry));
  }
}
