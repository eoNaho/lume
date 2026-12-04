import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { loadConfig, parseAnnasBaseUrl } from '../src/config.js';
import { annasProvider, parseAnnasSearch } from '../src/providers/annas.js';
import type { NetDeps } from '../src/providers/net.js';

const MD5_EPUB = '0123456789abcdef0123456789abcdef';
const MD5_PDF = 'fedcba9876543210fedcba9876543210';

const HTML = `<!doctype html>
<html><body>
  <div class="flex pt-3">
    <div id="list_cover_aarecord_id__1"><img src="https://covers.z-lib.sk/covers400/abc/cover.jpg"></div>
    <a class="js-vim-focus" href="/md5/${MD5_EPUB}">Clean Code: A Handbook</a>
    <a href="/search?q=Robert"><span class="icon-[mdi--user-edit]"></span>Robert C. Martin</a>
    <a href="/search?q=Prentice"><span class="icon-[mdi--company]"></span>Prentice Hall</a>
    <div class="font-semibold text-sm leading-[1.2]">English [en] · EPUB · 3.6MB · 2008 · 📕 Book (fiction)</div>
  </div>
  <div class="flex pt-3">
    <a class="js-vim-focus" href="/md5/${MD5_PDF}">Código Limpo</a>
    <div class="font-semibold text-sm leading-[1.2]">Portuguese [pt] · PDF · 12MB · 2019</div>
  </div>
  <div class="flex pt-3">
    <a class="js-vim-focus" href="/md5/nao-e-md5">Resultado inválido</a>
  </div>
</body></html>`;

const EPUB = Buffer.concat([
  Buffer.from([0x50, 0x4b, 3, 4]),
  Buffer.alloc(26),
  Buffer.from('mimetype'),
  Buffer.from('application/epub+zip'),
  Buffer.alloc(300, 7),
]);

const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const bytes = (value: Buffer) =>
  new Response(new Uint8Array(value), {
    headers: { 'content-type': 'application/epub+zip', 'content-length': String(value.length) },
  });

describe("Anna's Archive", () => {
  test('lê os cartões da busca e ignora links sem MD5', () => {
    const results = parseAnnasSearch(HTML, 'https://annas-archive.gd');
    assert.equal(results.length, 2);
    assert.deepEqual(
      results.map((r) => r.md5),
      [MD5_EPUB, MD5_PDF],
    );
    const first = results[0];
    assert.equal(first.title, 'Clean Code: A Handbook');
    assert.equal(first.author, 'Robert C. Martin');
    assert.equal(first.publisher, 'Prentice Hall');
    assert.equal(first.format, 'epub');
    assert.equal(first.year, '2008');
    assert.equal(first.language, 'English [en]');
    assert.equal(first.size, '3.6MB');
    assert.equal(first.cover_url, 'https://covers.z-lib.sk/covers400/abc/cover.jpg');
    assert.equal(first.url, `https://annas-archive.gd/md5/${MD5_EPUB}`);
    assert.equal(results[1].format, 'pdf');
    assert.equal(results[1].author, '');
    assert.equal(results[1].cover_url, null);
  });

  test('ignora links repetidos para o mesmo MD5', () => {
    const duplicated = `<div class="flex pt-3">
      <a class="js-vim-focus" href="/md5/${MD5_EPUB}">Clean Code</a>
      <a class="js-vim-focus" href="https://annas-archive.gd/md5/${MD5_EPUB}?x=1">Clean Code</a>
      <div class="font-semibold text-sm leading-[1.2]">English [en] · EPUB · 3.6MB · 2008</div>
    </div>`;
    assert.equal(parseAnnasSearch(duplicated, 'https://annas-archive.gd').length, 1);
  });

  test('idioma sem código não é confundido com o formato', () => {
    const html = `<div class="flex pt-3">
      <a class="js-vim-focus" href="/md5/${MD5_EPUB}">Livro</a>
      <div class="font-semibold text-sm leading-[1.2]">Dutch · EPUB · 0.4MB · 2014</div>
    </div>`;
    const [book] = parseAnnasSearch(html, 'https://annas-archive.gd');
    assert.equal(book.format, 'epub');
    assert.equal(book.language, null);
  });

  test('configuração: chave, espelho https e fonte opcional', () => {
    const cfg = loadConfig({
      LUME_PROVIDERS: 'annas,invalid',
      LUME_ANNAS_KEY: '  chave-secreta  ',
      LUME_ANNAS_BASE_URL: 'https://annas-archive.gd/',
    });
    assert.deepEqual(cfg.providers.enabled, ['annas']);
    assert.equal(cfg.providers.annasKey, 'chave-secreta');
    assert.equal(cfg.providers.annasBaseUrl, 'https://annas-archive.gd');
    assert.equal(parseAnnasBaseUrl(undefined), 'https://annas-archive.gd');
    assert.throws(() => parseAnnasBaseUrl('http://annas-archive.gd'), /https/);
  });

  describe('busca e download', () => {
    let dir = '';
    const calls: { url: URL; init?: RequestInit }[] = [];

    const fakeFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      calls.push({ url, init });
      if (url.hostname === 'annas-archive.gd' && url.pathname === '/account/' && init?.method === 'POST') {
        return new Response('', { status: 200, headers: { 'set-cookie': 'aa_account_id2=abc; Path=/; HttpOnly' } });
      }
      if (url.hostname === 'annas-archive.gd' && url.pathname === '/search') {
        return new Response(HTML, { status: 200, headers: { 'content-type': 'text/html' } });
      }
      if (url.hostname === 'annas-archive.gd' && url.pathname === '/dyn/api/fast_download.json') {
        return json({ download_url: 'https://downloads.example.org/file.epub' });
      }
      if (url.hostname === 'downloads.example.org') return bytes(EPUB);
      return new Response('not found', { status: 404 });
    };
    const lookup = async () => ['93.184.216.34'];
    const deps: NetDeps = { fetchImpl: fakeFetch, lookup };

    before(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-annas-test-'));
    });
    after(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });

    test('entra com a chave, filtra por formato/idioma, resolve e baixa', async () => {
      const provider = annasProvider('https://annas-archive.gd', 'chave-secreta', deps);
      const result = await provider.search('clean code', 1, { format: 'epub', language: 'en' });

      assert.equal(result.items.length, 1);
      assert.equal(result.hasMore, true);
      const item = result.items[0];
      assert.equal(item.ref, MD5_EPUB);
      assert.equal(item.language, 'en');
      assert.equal(item.year, 2008);
      assert.equal(item.files[0].format, 'epub');
      assert.equal(item.files[0].size, Math.round(3.6 * 1024 * 1024));
      assert.equal(item.cover, 'https://covers.z-lib.sk/covers400/abc/cover.jpg');
      assert.equal(item.canDownload, true);

      const login = calls.find((call) => call.url.pathname === '/account/');
      assert.equal(login?.init?.method, 'POST');
      assert.match(String(login?.init?.body), /key=chave-secreta/);

      const search = calls.find((call) => call.url.pathname === '/search');
      assert.equal(search?.url.searchParams.get('q'), 'clean code');
      assert.equal(search?.url.searchParams.get('ext'), 'epub');
      assert.equal(search?.url.searchParams.get('lang'), 'en');
      assert.match(String((search?.init?.headers as Record<string, string>)?.cookie), /aa_account_id2=abc/);

      assert.equal((await provider.resolve(MD5_EPUB)).title, 'Clean Code: A Handbook');

      const destination = path.join(dir, 'livro.tmp');
      const downloaded = await provider.download?.(MD5_EPUB, 'epub', destination, 10 * 1024 * 1024);
      assert.equal(downloaded?.size, EPUB.length);
      assert.equal(downloaded?.sha256, createHash('sha256').update(EPUB).digest('hex'));
      assert.equal(fs.existsSync(destination), true);

      const fast = calls.find((call) => call.url.pathname === '/dyn/api/fast_download.json');
      assert.equal(fast?.url.searchParams.get('md5'), MD5_EPUB);
      assert.equal(fast?.url.searchParams.get('key'), 'chave-secreta');
    });

    test('página sem resultados que só cita o DDoS-Guard em comentário não vira desafio', async () => {
      const provider = annasProvider('https://annas-archive.gd', undefined, {
        fetchImpl: async (input) => {
          const url = new URL(String(input));
          if (url.pathname === '/search') {
            return new Response('<html><body>// "text/css" for DDOS-GUARD caching.<p>Nenhum resultado.</p></body></html>', { status: 200 });
          }
          return new Response('not found', { status: 404 });
        },
        lookup,
      });
      const result = await provider.search('nada', 1);
      assert.deepEqual(result.items, []);
      assert.equal(result.hasMore, false);
    });

    test('sem chave, a busca funciona mas o download fica indisponível', async () => {
      const provider = annasProvider('https://annas-archive.gd', undefined, {
        fetchImpl: async (input) => {
          const url = new URL(String(input));
          if (url.pathname === '/search') return new Response(HTML, { status: 200 });
          return new Response('not found', { status: 404 });
        },
        lookup,
      });
      const result = await provider.search('clean code', 1, { format: 'epub' });
      assert.equal(result.items.length, 1);
      assert.equal(result.items[0].canDownload, false);
      await assert.rejects(
        provider.download?.(MD5_EPUB, 'epub', path.join(dir, 'sem-chave.tmp'), 10 * 1024 * 1024) ?? Promise.resolve(),
        /LUME_ANNAS_KEY/,
      );
    });

    test('chave recusada explica o que conferir', async () => {
      const provider = annasProvider('https://annas-archive.gd', 'chave-errada', {
        fetchImpl: async () => new Response('', { status: 200 }),
        lookup,
      });
      await assert.rejects(provider.search('clean code', 1), /recusou a chave da conta/);
    });

    test('desafio do DDoS-Guard força um novo login e repete a busca', async () => {
      let logins = 0;
      let searches = 0;
      const provider = annasProvider('https://annas-archive.gd', 'chave-secreta', {
        fetchImpl: async (input, init) => {
          const url = new URL(String(input));
          if (url.pathname === '/account/' && init?.method === 'POST') {
            logins++;
            return new Response('', { status: 200, headers: { 'set-cookie': `aa_account_id2=sessao-${logins}; Path=/` } });
          }
          if (url.pathname === '/search') {
            searches++;
            if (searches === 1) {
              return new Response('bloqueado', { status: 403, headers: { server: 'ddos-guard' } });
            }
            return new Response(HTML, { status: 200 });
          }
          return new Response('not found', { status: 404 });
        },
        lookup,
      });
      const result = await provider.search('clean code', 1, { format: 'epub' });
      assert.equal(result.items.length, 1);
      assert.equal(logins, 2);
      assert.equal(searches, 2);
    });

    test('recusa link de download que não seja https', async () => {
      const provider = annasProvider('https://annas-archive.gd', 'chave-secreta', {
        fetchImpl: async (input, init) => {
          const url = new URL(String(input));
          if (url.pathname === '/account/' && init?.method === 'POST') {
            return new Response('', { status: 200, headers: { 'set-cookie': 'aa_account_id2=abc; Path=/' } });
          }
          if (url.pathname === '/search') return new Response(HTML, { status: 200 });
          if (url.pathname === '/dyn/api/fast_download.json') return json({ download_url: 'http://downloads.example.org/file.epub' });
          return new Response('not found', { status: 404 });
        },
        lookup,
      });
      await provider.search('clean code', 1, { format: 'epub' });
      await assert.rejects(
        provider.download?.(MD5_EPUB, 'epub', path.join(dir, 'inseguro.tmp'), 10 * 1024 * 1024) ?? Promise.resolve(),
        /não usa https/,
      );
    });
  });
});
