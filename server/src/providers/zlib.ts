import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { detectFormat, type BookFormat } from '../library/format.js';
import { NetError } from './net.js';
import { zlibLanguageName } from './filters.js';
import type { Provider, ProviderBook, SearchFilters, SearchResult } from './types.js';

const PAGE_SIZE = 20;
const CACHE_MS = 10 * 60_000;
const REF = /^[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,200}$/;
const FORMATS: Record<string, BookFormat | undefined> = { epub: 'epub', pdf: 'pdf', cbz: 'cbz' };

interface ZlibBook {
  id?: string;
  name?: string;
  authors?: string[];
  publisher?: string;
  year?: string;
  language?: string;
  extension?: string;
  size?: string;
  description?: string;
  categories?: string;
  cover?: string;
}
interface ZlibSearch {
  books?: ZlibBook[];
  page?: number;
  total_pages?: number;
}

interface ZlibDownload {
  path?: string;
  size?: number;
}

export type ZlibRunner = (binary: string, args: string[], home: string, cwd: string, timeoutMs: number, maxBytes: number) => Promise<string>;

function formatOf(raw: string | undefined): BookFormat | undefined {
  const ext = raw?.trim().toLowerCase().replace(/^\./, '').split(/\s|\(/)[0];
  return ext ? FORMATS[ext] : undefined;
}

function numericSize(raw: string | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw.trim())) return undefined;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

function zlibError(message: string, code: 'network' | 'no_file' | 'too_big' | 'timeout' = 'network') {
  return new NetError(code, message);
}

function coverUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && (url.hostname === 'cdn-zlib.sk' || url.hostname.endsWith('.cdn-zlib.sk')) && !url.username && !url.password) {
      return url.toString();
    }
  } catch { /* metadata sem URL de capa válida */ }
  return undefined;
}

function run(
  binary: string,
  args: string[],
  home: string,
  cwd: string,
  timeoutMs: number,
  maxBytes: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      cwd,
      env: { ...process.env, HOME: home, USERPROFILE: home, ZLIB_DOWNLOAD_DIR: cwd },
      windowsHide: true,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let stderrBytes = 0;
    let outputBytes = 0;
    let interrupted: 'timeout' | 'too_big' | null = null;
    let checkingSize = false;
    let largestTotal = 0;
    let lastWrite = Date.now();
    const kill = () => { if (!child.killed) child.kill('SIGKILL'); };
    const timeout = setTimeout(() => { interrupted = 'timeout'; kill(); }, timeoutMs);
    const monitor = args[0] === 'download' ? setInterval(() => {
      if (checkingSize) return;
      checkingSize = true;
      void fsp.readdir(cwd, { withFileTypes: true }).then(async (entries) => {
        let total = 0;
        for (const entry of entries) {
          if (!entry.isFile()) continue;
          const info = await fsp.stat(path.join(cwd, entry.name));
          total += info.size;
          if (total > maxBytes) {
            interrupted = 'too_big';
            kill();
            break;
          }
        }
        if (total > largestTotal) {
          largestTotal = total;
          lastWrite = Date.now();
        }
        if (!interrupted && Date.now() - lastWrite >= 60_000) {
          interrupted = 'timeout';
          kill();
        }
      }).catch(() => {}).finally(() => { checkingSize = false; });
    }, 50) : undefined;
    monitor?.unref();
    child.stdout.on('data', (chunk: Buffer) => {
      outputBytes += chunk.length;
      if (outputBytes > 1024 * 1024) {
        interrupted = 'too_big';
        kill();
      } else stdout.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrBytes < 16 * 1024) {
        stderr.push(chunk.subarray(0, 16 * 1024 - stderrBytes));
        stderrBytes += chunk.length;
      }
    });
    child.once('error', (error) => {
      clearTimeout(timeout);
      clearInterval(monitor);
      reject(zlibError((error as NodeJS.ErrnoException).code === 'ENOENT'
        ? 'O cliente zlib não está instalado neste servidor.'
        : 'Não foi possível iniciar o cliente zlib.'));
    });
    child.once('close', (code) => {
      clearTimeout(timeout);
      clearInterval(monitor);
      if (interrupted === 'too_big') return reject(zlibError('O arquivo excede o limite de importação deste servidor.', 'too_big'));
      if (interrupted === 'timeout') return reject(zlibError(
        args[0] === 'download'
          ? 'A transferência da Z-Library ficou sem resposta ou passou do tempo máximo. Tente novamente.'
          : 'A busca na Z-Library demorou demais para responder. Tente novamente.',
        'timeout',
      ));
      if (code !== 0) {
        const details = Buffer.concat(stderr).toString('utf8').replace(/\x1b\[[0-9;]*m/g, '').trim();
        const message = /not logged in|session expired/i.test(details)
          ? 'O cliente zlib não está conectado. O administrador precisa entrar no servidor e fazer login no zlib.'
          : 'O cliente zlib não conseguiu concluir o pedido. Confira a sessão e tente de novo.';
        return reject(zlibError(message));
      }
      resolve(Buffer.concat(stdout).toString('utf8'));
    });
  });
}

function parseSearch(raw: string): ZlibSearch {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || !Array.isArray((value as ZlibSearch).books)) throw new Error();
    return value as ZlibSearch;
  } catch {
    throw zlibError('O cliente zlib retornou uma busca inválida.');
  }
}

function mapBook(book: ZlibBook): ProviderBook | null {
  const ref = book.id?.trim() ?? '';
  const title = book.name?.trim() ?? '';
  const format = formatOf(book.extension);
  if (!REF.test(ref) || !title || !format) return null;
  const year = Number(book.year);
  return {
    ref,
    title,
    author: (book.authors ?? []).filter((s) => typeof s === 'string').join('; '),
    language: book.language?.trim() ?? '',
    year: Number.isInteger(year) && year > 0 ? year : undefined,
    genre: book.categories?.trim().slice(0, 80) || undefined,
    description: book.description?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000) || undefined,
    cover: coverUrl(book.cover),
    files: [{ format, size: numericSize(book.size) }],
  };
}

async function sha256(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

export function zlibProvider(binary: string, home: string, runner: ZlibRunner = run): Provider {
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const refs = new Map<string, { book: ProviderBook; expiresAt: number }>();
  return {
    id: 'zlib',
    name: 'Z-Library',
    description: 'Busque por título ou autor. O servidor usa a sessão local do cliente zlib e adiciona a edição ao catálogo.',
    kind: 'builtin',
    hosts: ['cdn-zlib.sk'],
    allowPrivate: false,

    async search(query, page, filters: SearchFilters = {}): Promise<SearchResult> {
      const term = query.trim();
      if (!term) return { items: [], hasMore: false };
      const args = ['search', '--json', '--full-title', '--count', String(PAGE_SIZE), '--page', String(page)];
      if (filters.format) args.push('--format', filters.format);
      const language = zlibLanguageName(filters.language);
      if (language) args.push('--language', language);
      if (filters.fromYear) args.push('--from-year', String(filters.fromYear));
      if (filters.toYear) args.push('--to-year', String(filters.toYear));
      args.push('--', term);
      const raw = await runner(binary, args, home, home, 45_000, 1024 * 1024);
      const response = parseSearch(raw);
      const items = (response.books ?? []).map(mapBook).filter((b): b is ProviderBook => !!b);
      const expiresAt = Date.now() + CACHE_MS;
      for (const book of items) refs.set(book.ref, { book, expiresAt });
      for (const [ref, value] of refs) if (value.expiresAt <= Date.now()) refs.delete(ref);
      while (refs.size > 500) refs.delete(refs.keys().next().value!);
      return { items, hasMore: page < Math.min(50, response.total_pages ?? page) };
    },

    async resolve(ref) {
      if (!REF.test(ref)) throw zlibError('Referência de livro inválida.', 'no_file');
      const cached = refs.get(ref);
      if (!cached || cached.expiresAt <= Date.now()) throw zlibError('A busca expirou. Pesquise o livro novamente.', 'no_file');
      return cached.book;
    },

    async download(ref, format, destination, maxBytes) {
      if (!REF.test(ref)) throw zlibError('Referência de livro inválida.', 'no_file');
      const item = refs.get(ref);
      const advertised = item?.book.files.find((f) => f.format === format);
      if (!item || item.expiresAt <= Date.now() || !advertised) {
        throw zlibError('A busca expirou ou o formato não está disponível. Pesquise o livro novamente.', 'no_file');
      }
      if (advertised.size && advertised.size > maxBytes) throw zlibError('O arquivo excede o limite de importação deste servidor.', 'too_big');
      const dir = `${destination}.zlib`;
      await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
      try {
        const raw = await runner(binary, ['download', ref, '--dir', path.resolve(dir), '--json', '--no-embed'], home, dir, 180_000, maxBytes);
        let result: ZlibDownload;
        try { result = JSON.parse(raw) as ZlibDownload; } catch { throw zlibError('O cliente zlib retornou um resultado de download inválido.'); }
        if (typeof result?.path !== 'string' || !result.path) throw zlibError('O cliente zlib não informou onde salvou o arquivo.');
        const file = path.resolve(dir, result.path);
        if (path.dirname(file) !== path.resolve(dir)) throw zlibError('O cliente zlib salvou fora da pasta temporária.');
        const stat = await fsp.lstat(file).catch(() => null);
        if (!stat?.isFile() || stat.size <= 0) throw zlibError('O cliente zlib não salvou um arquivo.');
        if (stat.size > maxBytes) throw zlibError('O arquivo excede o limite de importação deste servidor.', 'too_big');
        const head = Buffer.alloc(1024);
        const fd = await fsp.open(file, 'r');
        let n: number;
        try { ({ bytesRead: n } = await fd.read(head, 0, head.length, 0)); } finally { await fd.close(); }
        const actual = detectFormat(head.subarray(0, n), format);
        if (actual !== format) throw zlibError('O arquivo baixado não corresponde ao formato anunciado.', 'no_file');
        await fsp.copyFile(file, destination);
        return { format, size: stat.size, sha256: await sha256(destination) };
      } finally {
        await fsp.rm(dir, { recursive: true, force: true });
      }
    },
  };
}
