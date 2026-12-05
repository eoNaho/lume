import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zipSync, type Zippable } from 'fflate';
import { CbrError, MAX_FILES, MAX_UNPACKED } from './cbr.js';

export const is7z = (b: Uint8Array) =>
  b.length >= 6 && b[0] === 0x37 && b[1] === 0x7a && b[2] === 0xbc && b[3] === 0xaf && b[4] === 0x27 && b[5] === 0x1c;

const IMG = /\.(jpe?g|png|webp|gif|avif)$/i;

function sevenBin(): string | null {
  for (const name of ['7z', '7za', '7zz']) {
    const fromPath = process.env.PATH?.split(path.delimiter) ?? [];
    for (const dir of fromPath) {
      const candidate = path.join(dir, process.platform === 'win32' ? `${name}.exe` : name);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function run(bin: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    child.stderr.on('data', (c: Buffer) => {
      err += c.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new CbrError('broken', err.trim() || 'Não deu para abrir este CB7.'));
    });
  });
}

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, acc);
    else acc.push(p);
  }
  return acc;
}

/** CB7 (7z) → CBZ. Precisa do p7zip (`7z`) no PATH — a imagem Docker do servidor instala. */
export async function cb7ToCbz(data: Uint8Array): Promise<{ zip: Uint8Array; files: number }> {
  if (!is7z(data)) throw new CbrError('not_rar', 'O arquivo não é um CB7 (7z).');
  const bin = sevenBin();
  if (!bin) throw new CbrError('broken', 'Este servidor não tem o p7zip para abrir CB7. Atualize a imagem Docker.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-7z-'));
  try {
    const archive = path.join(tmp, 'in.cb7');
    const outDir = path.join(tmp, 'out');
    fs.mkdirSync(outDir);
    fs.writeFileSync(archive, data);
    await run(bin, ['x', `-o${outDir}`, '-y', archive], tmp);
    const files = walk(outDir);
    if (files.length > MAX_FILES) throw new CbrError('too_big', 'Este CB7 tem arquivos demais.');
    const zipped: Zippable = {};
    let total = 0;
    let count = 0;
    for (const file of files) {
      const rel = path.relative(outDir, file).replace(/\\/g, '/');
      if (!IMG.test(rel) && !/(^|\/)comicinfo\.xml$/i.test(rel)) continue;
      if (rel.split('/').some((p) => p === '..' || p.startsWith('.'))) continue;
      const bytes = fs.readFileSync(file);
      total += bytes.length;
      if (total > MAX_UNPACKED) throw new CbrError('too_big', 'Este CB7 descompactado passa de 1 GB.');
      zipped[rel] = [bytes, { level: 0 }];
      count++;
    }
    if (count === 0) throw new CbrError('empty', 'Nenhuma imagem neste CB7.');
    return { zip: zipSync(zipped), files: count };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
