import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { runBackup } from '../src/backup.js';
import { loadConfig, parseOpdsFeeds, type Config } from '../src/config.js';
import { detectFormat, safeFilename } from '../src/library/format.js';
import { NetError, assertSafeUrl, hostAllowed, isPrivateIp, safeFetch } from '../src/providers/net.js';
import { naturalName } from '../src/providers/gutenberg.js';
import { matchesOpenLibrarySearch, openLibrarySearchQuery, pickArchiveFiles } from '../src/providers/openlibrary.js';
import { decodeRef, nextLink, parseOpdsEntries } from '../src/providers/opds.js';
import { zlibProvider } from '../src/providers/zlib.js';

// ---------- internet falsa ----------

type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;
const routes = new Map<string, Handler>();
const calls: string[] = [];
const fakeFetch: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  calls.push(url.toString());
  const h = routes.get(url.toString()) ?? routes.get(`${url.origin}${url.pathname}`);
  if (!h) return new Response('not found', { status: 404 });
  return h(url, init);
};
const fakeLookup = async (host: string) => (host === 'interno.example' ? ['10.0.0.5'] : ['93.184.216.34']);

const EPUB = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(26), Buffer.from('mimetype'), Buffer.from('application/epub+zip'), Buffer.alloc(300, 7)]);
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(300, 9)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100, 1)]);
const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
const bytes = (b: Buffer, type = 'application/octet-stream') => new Response(new Uint8Array(b), { headers: { 'content-type': type, 'content-length': String(b.length) } });

const gutendexBook = (id: number, title = 'Dom Casmurro') => ({
  id, title, authors: [{ name: 'Assis, Machado de' }], languages: ['pt'], subjects: ['Brazil -- Fiction'], bookshelves: ['Category: Novels'],
  formats: { 'application/epub+zip': `https://www.gutenberg.org/ebooks/${id}.epub.images`, 'image/jpeg': `https://www.gutenberg.org/cache/epub/${id}/cover.jpg` },
});

// ---------- servidor ----------

let app: FastifyInstance;
let config: Config;
let dir: string;
let admin = '';
let ana = '';
let bia = '';

const auth = (t?: string) => ({ ...(t ? { authorization: `Bearer ${t}` } : {}), 'content-type': 'application/json' });
const post = (url: string, body: unknown, t?: string) => app.inject({ method: 'POST', url, headers: auth(t), payload: JSON.stringify(body) });
const get = (url: string, t?: string, headers: Record<string, string> = {}) => app.inject({ method: 'GET', url, headers: { ...(t ? { authorization: `Bearer ${t}` } : {}), ...headers } });
const del = (url: string, t?: string) => app.inject({ method: 'DELETE', url, headers: t ? { authorization: `Bearer ${t}` } : {} });

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-lib-'));
  ({ app, config } = await buildApp(
    {
      dataDir: dir,
      backup: { enabled: false, hour: 4, keep: 2, dir: path.join(dir, 'backups') },
      quotaBytes: 0,
      providers: { enabled: ['gutenberg', 'openlibrary'], opds: [{ id: 'casa', url: 'http://192.168.1.50:8080/opds' }], importPolicy: 'users', maxBytes: 1024 * 1024, hourlyLimit: 0 },
    },
    { logger: false, net: { fetchImpl: fakeFetch, lookup: fakeLookup } },
  ));
  admin = (await post('/v1/auth/register', { username: 'admin', password: 'senha-forte-1', displayName: 'Admin' })).json().token;
  const inv = async () => (await post('/v1/admin/invites', {}, admin)).json().code as string;
  ana = (await post('/v1/auth/register', { username: 'ana', password: 'senha-forte-2', displayName: 'Ana', invite: await inv() })).json().token;
  bia = (await post('/v1/auth/register', { username: 'bia', password: 'senha-forte-3', displayName: 'Bia', invite: await inv() })).json().token;
});
after(async () => {
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('rede segura', () => {
  const opts = { hosts: ['gutendex.com', 'gutenberg.org'] };
  const deps = { fetchImpl: fakeFetch, lookup: fakeLookup };

  test('hosts: exato, subdomínio e "=" só o próprio', () => {
    assert.equal(hostAllowed('www.gutenberg.org', ['gutenberg.org']), true);
    assert.equal(hostAllowed('gutenberg.org', ['gutenberg.org']), true);
    assert.equal(hostAllowed('malgutenberg.org', ['gutenberg.org']), false); // não basta terminar igual
    assert.equal(hostAllowed('gutenberg.org.evil.com', ['gutenberg.org']), false);
    assert.equal(hostAllowed('a.casa.lan', ['=casa.lan']), false);
    assert.equal(hostAllowed('casa.lan', ['=casa.lan']), true);
  });

  test('IPs privados, locais, CGNAT e nuvem de metadados são reconhecidos', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.2', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', 'lixo']) {
      assert.equal(isPrivateIp(ip), true, ip);
    }
    for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) assert.equal(isPrivateIp(ip), false, ip);
  });

  test('recusa http, usuário na URL, porta estranha, outro host e host que resolve para a rede interna', async () => {
    const bad = async (u: string, o = opts) => assert.rejects(assertSafeUrl(u, o, deps), (e: unknown) => e instanceof NetError && e.code === 'blocked', u);
    await bad('http://gutendex.com/books');
    await bad('https://user:pass@gutendex.com/books');
    await bad('https://gutendex.com:8443/books');
    await bad('https://evil.example/books');
    await bad('file:///etc/passwd');
    await bad('https://interno.example/x', { hosts: ['interno.example'] }); // host permitido, mas resolve para 10.0.0.5
    await bad('https://127.0.0.1/x', { hosts: ['127.0.0.1'] });
    await assertSafeUrl('https://www.gutenberg.org/ebooks/1.epub', opts, deps); // o permitido passa
  });

  test('redirecionamento para fora da lista é bloqueado a cada passo', async () => {
    routes.set('https://gutendex.com/r', () => new Response(null, { status: 302, headers: { location: 'https://evil.example/segredo' } }));
    routes.set('https://gutendex.com/ok', () => new Response(null, { status: 302, headers: { location: 'https://www.gutenberg.org/final' } }));
    routes.set('https://www.gutenberg.org/final', () => new Response('ok'));
    await assert.rejects(safeFetch('https://gutendex.com/r', opts, deps), (e: unknown) => e instanceof NetError && e.code === 'blocked');
    const { res } = await safeFetch('https://gutendex.com/ok', opts, deps);
    assert.equal(await res.text(), 'ok');
  });

  test('catálogo OPDS do admin pode ser privado e http', async () => {
    const o = { hosts: ['=192.168.1.50'], allowPrivate: true };
    assert.equal((await assertSafeUrl('http://192.168.1.50:8080/opds', o, deps)).hostname, '192.168.1.50');
  });
});

describe('formato e configuração', () => {
  test('detecta EPUB, PDF e CBZ pelo conteúdo; o resto não é livro', () => {
    assert.equal(detectFormat(EPUB), 'epub');
    assert.equal(detectFormat(PDF), 'pdf');
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(200, 1)]);
    assert.equal(detectFormat(zip), null); // zip qualquer não vale
    assert.equal(detectFormat(zip, 'cbz'), 'cbz'); // só se a fonte anunciou CBZ
    assert.equal(detectFormat(Buffer.from('<!doctype html><html>')), null);
  });

  test('nome de arquivo seguro', () => {
    assert.equal(safeFilename('Dom Casmurro', 'epub'), 'Dom-Casmurro.epub');
    assert.equal(safeFilename('../../etc/passwd', 'pdf'), 'etc-passwd.pdf');
    assert.equal(safeFilename('Ação & Reação!', 'epub'), 'Acao-Reacao.epub');
    assert.equal(safeFilename('???', 'cbz'), 'livro.cbz');
  });

  test('LUME_OPDS_FEEDS: ids válidos, sem repetir nem usar nome de fonte embutida, só http(s)', () => {
    const feeds = parseOpdsFeeds('casa=http://x.lan/opds, se=https://standardebooks.org/opds, gutenberg=https://g.org, ruim, a=ftp://x, casa=https://outro.org');
    assert.deepEqual(feeds.map((f) => f.id), ['casa', 'se']);
  });

  test('Z-Library é opcional e guarda a sessão no diretório de dados do servidor', () => {
    const cfg = loadConfig({ LUME_DATA_DIR: '/srv/lume', LUME_PROVIDERS: 'zlib,invalid' });
    assert.deepEqual(cfg.providers.enabled, ['zlib']);
    assert.equal(cfg.providers.zlibHome, path.resolve('/srv/lume/zlib-home'));
    assert.equal(cfg.providers.zlibBinary, 'zlib');
  });
});

describe('cliente zlib', () => {
  test('busca resultados no formato oficial e baixa pelo ref id:hash com limite e validação', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-zlib-test-'));
    const calls: string[][] = [];
    const provider = zlibProvider('zlib-test', home, async (_bin, args, _home, cwd, _timeout, maxBytes) => {
      calls.push(args);
      if (args[0] === 'search') {
        return JSON.stringify({ page: 1, total_pages: 2, books: [
          { id: '123:abc-123', name: 'Dune', authors: ['Frank Herbert'], extension: 'EPUB', size: '400', year: '1965', language: 'en', description: '<p>Um livro.</p>' },
          { id: 'bad;ref', name: 'Inválido', extension: 'EPUB' },
          { id: '456:def', name: 'Formato não compatível', extension: 'MOBI' },
        ] });
      }
      assert.deepEqual(args.slice(0, 2), ['download', '123:abc-123']);
      assert.equal(maxBytes, 1024 * 1024);
      assert.ok(args.includes('--no-embed'));
      const target = path.join(cwd, 'Dune.epub');
      fs.writeFileSync(target, EPUB);
      return JSON.stringify({ id: '123:abc-123', name: 'Dune', path: 'Dune.epub', size: EPUB.length });
    });
    try {
      const search = await provider.search('Dune', 1);
      assert.equal(search.items.length, 1);
      assert.equal(search.hasMore, true);
      assert.equal(search.items[0].title, 'Dune');
      assert.equal(search.items[0].author, 'Frank Herbert');
      assert.equal(search.items[0].files[0].format, 'epub');
      assert.equal(search.items[0].files[0].size, 400);
      assert.deepEqual(calls[0], ['search', '--json', '--full-title', '--count', '20', '--page', '1', '--', 'Dune']);
      assert.equal((await provider.resolve('123:abc-123')).title, 'Dune');
      const destination = path.join(home, 'import.tmp');
      const imported = await provider.download?.('123:abc-123', 'epub', destination, 1024 * 1024);
      assert.equal(imported?.size, EPUB.length);
      assert.equal(imported?.sha256, createHash('sha256').update(EPUB).digest('hex'));
      assert.deepEqual(calls[1].slice(0, 3), ['download', '123:abc-123', '--dir']);
      assert.equal(fs.existsSync(destination), true);
      assert.equal(fs.existsSync(`${destination}.zlib`), false);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
});

describe('fontes (parsers)', () => {
  test('Gutenberg: "Sobrenome, Nome" vira "Nome Sobrenome"', () => {
    assert.equal(naturalName('Austen, Jane'), 'Jane Austen');
    assert.equal(naturalName('Machado de Assis'), 'Machado de Assis');
  });

  test('Internet Archive: prefere EPUB, depois PDF, e ignora arquivos privados ou protegidos', () => {
    const files = [
      { name: 'x_bw.pdf', format: 'PDF' },
      { name: 'x.pdf', format: 'Text PDF' },
      { name: 'secreto.epub', format: 'EPUB', private: 'true' },
      { name: 'dir/livro x.epub', format: 'EPUB', size: '1234', private: 'false' },
      { name: '../fora.pdf', format: 'Text PDF' },
      { name: 'x.acsm', format: 'LCP Encrypted EPUB' },
    ];
    const out = pickArchiveFiles('id123', files);
    assert.deepEqual(out.map((f) => f.format), ['epub', 'pdf']);
    assert.equal(out[0].url, 'https://archive.org/download/id123/dir/livro%20x.epub');
    assert.equal(out[0].size, 1234);
    assert.match(out[1].url, /x\.pdf$/);
  });

  test('Open Library: restringe busca a título/autor e trata ISBN', () => {
    assert.equal(openLibrarySearchQuery('978-0-14-143951-8'), 'isbn:9780141439518');
    assert.equal(openLibrarySearchQuery('Pride & Prejudice'), '(title:(Pride \\& Prejudice) OR author:(Pride \\& Prejudice))');
    assert.equal(matchesOpenLibrarySearch({ title: 'The Hobbit', author_name: ['J.R.R. Tolkien'] }, 'Hobbit'), true);
    assert.equal(matchesOpenLibrarySearch({ title: 'American Film', author_name: ['American Film Institute'] }, 'Hobbit'), false);
    assert.equal(matchesOpenLibrarySearch({ title: 'Words of uncommon shape', author_name: ['P.T. Barber'] }, 'Hobbit'), false);
  });

  const FEED = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/terms/">
    <link rel="search" type="application/atom+xml" href="/opds/search?q={searchTerms}"/>
    <link rel="next" href="/opds?page=2"/>
    <entry><title>Navegar por autor</title><link rel="subsection" href="/opds/autores" type="application/atom+xml"/></entry>
    <entry><title>Livro &amp; Cia</title><author><name>Ana Souza</name></author><dc:language>pt</dc:language><published>2019-05-01T00:00:00Z</published>
      <summary type="html">&lt;p&gt;Um &lt;b&gt;resumo&lt;/b&gt;.&lt;/p&gt;</summary>
      <link rel="http://opds-spec.org/acquisition/open-access" type="application/epub+zip" href="/files/livro.epub" length="1000"/>
      <link rel="http://opds-spec.org/acquisition" type="application/pdf" href="/files/livro.pdf"/>
      <link rel="http://opds-spec.org/image" type="image/jpeg" href="/img/livro.jpg"/></entry>
  </feed>`;

  test('OPDS: lê livros, ignora navegação, resolve links relativos e carrega o livro no ref', () => {
    const items = parseOpdsEntries(FEED, 'http://192.168.1.50:8080/opds');
    assert.equal(items.length, 1);
    const b = items[0];
    assert.equal(b.title, 'Livro & Cia');
    assert.equal(b.author, 'Ana Souza');
    assert.equal(b.year, 2019);
    assert.equal(b.description, 'Um resumo .');
    assert.deepEqual(b.files.map((f) => [f.format, f.url]), [['epub', 'http://192.168.1.50:8080/files/livro.epub'], ['pdf', 'http://192.168.1.50:8080/files/livro.pdf']]);
    assert.equal(b.cover, 'http://192.168.1.50:8080/img/livro.jpg');
    assert.equal(nextLink(FEED, 'http://192.168.1.50:8080/opds'), 'http://192.168.1.50:8080/opds?page=2');
    const back = decodeRef(b.ref);
    assert.equal(back.title, 'Livro & Cia');
    assert.equal(back.files.length, 2);
    assert.throws(() => decodeRef('lixo-que-nao-e-base64-json'), (e: unknown) => e instanceof NetError);
  });
});

describe('catálogo e fontes (HTTP)', () => {
  before(() => {
    routes.clear();
    routes.set('https://gutendex.com/books', (u) => json({ results: [gutendexBook(1), { id: 2, title: 'Sem EPUB', formats: {} }], next: u.searchParams.get('page') === '2' ? null : 'https://gutendex.com/books?page=2' }));
    routes.set('https://gutendex.com/books/1', () => json(gutendexBook(1)));
    routes.set('https://gutendex.com/books/3', () => json(gutendexBook(3, 'Memórias Póstumas')));
    routes.set('https://gutendex.com/books/4', () => json({ ...gutendexBook(4, 'Fora'), formats: { 'application/epub+zip': 'https://evil.example/x.epub' } }));
    routes.set('https://gutendex.com/books/5', () => json(gutendexBook(5, 'HTML no lugar')));
    routes.set('https://gutendex.com/books/6', () => json(gutendexBook(6, 'Gigante')));
    routes.set('https://www.gutenberg.org/ebooks/1.epub.images', () => bytes(EPUB, 'application/epub+zip'));
    routes.set('https://www.gutenberg.org/ebooks/3.epub.images', () => bytes(Buffer.concat([EPUB, Buffer.from('outro')]), 'application/epub+zip'));
    routes.set('https://www.gutenberg.org/ebooks/5.epub.images', () => bytes(Buffer.from('<!doctype html><html>erro</html>'), 'text/html'));
    routes.set('https://www.gutenberg.org/ebooks/6.epub.images', () => new Response(new Uint8Array(10), { headers: { 'content-length': String(5 * 1024 * 1024) } }));
    routes.set('https://www.gutenberg.org/cache/epub/1/cover.jpg', () => bytes(JPEG, 'image/jpeg'));
  });

  test('exige login', async () => {
    assert.equal((await get('/v1/library')).statusCode, 401);
    assert.equal((await get('/v1/providers')).statusCode, 401);
    assert.equal((await post('/v1/providers/gutenberg/import', { ref: '1' })).statusCode, 401);
  });

  test('lista as fontes ligadas, inclusive o OPDS do admin, e quem pode importar', async () => {
    const r = (await get('/v1/providers', ana)).json();
    assert.deepEqual(r.providers.map((p: { id: string }) => p.id).sort(), ['casa', 'gutenberg', 'openlibrary']);
    assert.equal(r.canImport, true);
  });

  test('busca na fonte: mostra só livros com EPUB, capa repassada pelo servidor e ainda fora do catálogo', async () => {
    const r = (await get('/v1/providers/gutenberg/search?q=casmurro', ana)).json();
    assert.equal(r.items.length, 1);
    const it = r.items[0];
    assert.equal(it.title, 'Dom Casmurro');
    assert.equal(it.author, 'Machado de Assis');
    assert.equal(it.genre, 'Novels');
    assert.equal(it.libraryId, null);
    assert.match(it.cover, /^\/v1\/providers\/gutenberg\/cover\?u=/);
    assert.equal(r.hasMore, true);
    assert.equal((await get('/v1/providers/inexistente/search?q=a', ana)).statusCode, 404);
  });

  test('importar: baixa para o catálogo, guarda a capa, e importar de novo não baixa outra vez', async () => {
    const r = await post('/v1/providers/gutenberg/import', { ref: '1' }, ana);
    assert.equal(r.statusCode, 201);
    const book = r.json().book;
    assert.equal(r.json().created, true);
    assert.equal(book.title, 'Dom Casmurro');
    assert.equal(book.format, 'epub');
    assert.equal(book.hasCover, true);
    assert.equal(book.size, EPUB.length);
    assert.equal(book.source, 'gutenberg');
    assert.equal(book.addedByName, 'Ana');
    assert.equal(book.mine, true);

    const before = calls.length;
    const again = await post('/v1/providers/gutenberg/import', { ref: '1' }, bia);
    assert.equal(again.statusCode, 200);
    assert.equal(again.json().created, false);
    assert.equal(again.json().book.id, book.id);
    assert.equal(again.json().book.mine, false); // a Bia não foi quem trouxe
    assert.equal(calls.length, before, 'não deve ir à internet de novo');

    const s = (await get('/v1/providers/gutenberg/search?q=casmurro', bia)).json();
    assert.equal(s.items[0].libraryId, book.id); // a busca já mostra que está no catálogo
  });

  test('todas as contas veem o mesmo catálogo; busca por título e autor, sem confundir % e _', async () => {
    const all = (await get('/v1/library', bia)).json();
    assert.equal(all.total, 1);
    assert.equal((await get('/v1/library?q=machado', bia)).json().total, 1);
    assert.equal((await get('/v1/library?q=casm', bia)).json().total, 1);
    assert.equal((await get('/v1/library?q=zzz', bia)).json().total, 0);
    assert.equal((await get('/v1/library?q=%25', bia)).json().total, 0); // "%" literal, não curinga
    assert.equal((await get('/v1/library?limit=0', bia)).statusCode, 400);
  });

  test('importação em segundo plano informa o andamento, reaproveita o pedido e protege a consulta', async () => {
    const pending = Promise.withResolvers<Response>();
    const edition = Buffer.concat([EPUB, Buffer.from('edição em português')]);
    const file = () => bytes(edition, 'application/epub+zip');
    routes.set('https://gutendex.com/books/99', () => json(gutendexBook(99)));
    routes.set('https://www.gutenberg.org/ebooks/99.epub.images', () => pending.promise);
    const url = '/v1/providers/gutenberg/import';
    const request = { ref: '99', background: true };
    let added: string | undefined;
    try {
      const started = await post(url, request, ana);
      assert.equal(started.statusCode, 202);
      const id = started.json().jobId;
      const statusUrl = `/v1/providers/imports/${id}`;
      assert.equal((await get(statusUrl, ana)).json().state, 'working');
      assert.equal((await get(statusUrl, bia)).statusCode, 404);
      assert.equal((await post(url, request, ana)).json().jobId, id);
      pending.resolve(file());
      let status = (await get(statusUrl, ana)).json();
      for (let i = 0; i < 20 && status.state === 'working'; i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        status = (await get(statusUrl, ana)).json();
      }
      assert.equal(status.state, 'done');
      added = status.book.id;
      assert.equal(status.book.format, 'epub');
      assert.equal(status.created, true);
      const downloaded = await get(`/v1/library/${added}/file`, ana);
      assert.equal(downloaded.statusCode, 200);
      assert.deepEqual(downloaded.rawPayload, edition);
      assert.equal((await post(url, request, ana)).json().book.id, added);
    } finally {
      pending.resolve(file());
      if (added) await del(`/v1/library/${added}`, ana);
    }
    assert.equal((await post(url, { ref: '1', format: 'pdf' }, ana)).statusCode, 409);
  });

  test('importações em segundo plano da mesma pessoa entram numa fila em vez de serem recusadas', async () => {
    const first = Promise.withResolvers<Response>();
    routes.set('https://gutendex.com/books/97', () => json(gutendexBook(97, 'Primeiro da fila')));
    routes.set('https://www.gutenberg.org/ebooks/97.epub.images', () => first.promise);
    routes.set('https://gutendex.com/books/98', () => json(gutendexBook(98, 'Segundo da fila')));
    routes.set('https://www.gutenberg.org/ebooks/98.epub.images', () => bytes(Buffer.concat([EPUB, Buffer.from('98')]), 'application/epub+zip'));
    const url = '/v1/providers/gutenberg/import';
    const added: string[] = [];
    const waitDone = async (statusUrl: string) => {
      let status = (await get(statusUrl, ana)).json();
      for (let i = 0; i < 50 && status.state === 'working'; i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        status = (await get(statusUrl, ana)).json();
      }
      return status;
    };
    try {
      const a = await post(url, { ref: '97', background: true }, ana);
      const b = await post(url, { ref: '98', background: true }, ana);
      assert.equal(a.statusCode, 202);
      assert.equal(b.statusCode, 202);
      const second = `/v1/providers/imports/${b.json().jobId}`;
      assert.equal((await get(second, ana)).json().queued, true);
      // o pedido sem segundo plano continua recusado enquanto há fila
      assert.equal((await post(url, { ref: '3' }, ana)).json().error, 'busy');
      first.resolve(bytes(Buffer.concat([EPUB, Buffer.from('97')]), 'application/epub+zip'));
      const one = await waitDone(`/v1/providers/imports/${a.json().jobId}`);
      const two = await waitDone(second);
      assert.equal(one.state, 'done');
      assert.equal(two.state, 'done');
      added.push(one.book.id, two.book.id);
    } finally {
      first.resolve(bytes(EPUB, 'application/epub+zip'));
      for (const id of added) await del(`/v1/library/${id}`, ana);
    }
  });

  test('baixar o arquivo do catálogo, inteiro e por faixa; e a capa', async () => {
    const id = (await get('/v1/library', ana)).json().books[0].id as string;
    const full = await get(`/v1/library/${id}/file`, bia);
    assert.equal(full.statusCode, 200);
    assert.deepEqual(full.rawPayload, EPUB);
    assert.match(String(full.headers['content-disposition']), /Dom-Casmurro\.epub/);
    const head = await app.inject({ method: 'HEAD', url: `/v1/library/${id}/file`, headers: { authorization: `Bearer ${bia}` } });
    assert.equal(head.statusCode, 200);
    assert.equal(head.headers['content-length'], String(EPUB.length));
    assert.equal(head.rawPayload.length, 0);
    const part = await get(`/v1/library/${id}/file`, bia, { range: 'bytes=0-9' });
    assert.equal(part.statusCode, 206);
    assert.equal(part.rawPayload.length, 10);
    const cover = await get(`/v1/library/${id}/cover`, bia);
    assert.equal(cover.statusCode, 200);
    assert.equal(cover.headers['content-type'], 'image/jpeg');
    assert.equal((await get('/v1/library/lb_0000000000000000/file', bia)).statusCode, 404);
    assert.equal((await get('/v1/library/../../etc/passwd/file', bia)).statusCode, 404);
  });

  test('bloqueia livro cujo arquivo está num host fora da lista', async () => {
    const r = await post('/v1/providers/gutenberg/import', { ref: '4' }, ana);
    assert.equal(r.statusCode, 502);
    assert.equal(r.json().error, 'blocked');
    assert.equal(calls.some((u) => u.includes('evil.example')), false, 'nem chegou a pedir');
  });

  test('recusa o que a fonte entregou e não é livro (HTML), sem deixar sobra no disco', async () => {
    const r = await post('/v1/providers/gutenberg/import', { ref: '5' }, ana);
    assert.equal(r.statusCode, 502);
    assert.equal(r.json().error, 'invalid_file');
    assert.equal((await get('/v1/library', ana)).json().total, 1);
    assert.deepEqual(fs.readdirSync(path.join(dir, 'library')).filter((f) => f.endsWith('.tmp')), []);
  });

  test('recusa arquivo acima do limite do servidor', async () => {
    const r = await post('/v1/providers/gutenberg/import', { ref: '6' }, ana);
    assert.equal(r.statusCode, 413);
    assert.equal(r.json().error, 'too_big');
  });

  test('limite de importações por hora', async () => {
    config.providers.hourlyLimit = 1;
    const r = await post('/v1/providers/gutenberg/import', { ref: '3' }, ana); // a Ana já importou 1 nesta hora
    assert.equal(r.statusCode, 429);
    assert.equal(r.json().error, 'rate');
    assert.equal((await post('/v1/providers/gutenberg/import', { ref: '3' }, bia)).statusCode, 201); // a Bia ainda não
    config.providers.hourlyLimit = 0;
  });

  test('política "só admin": quem não é admin recebe 403, o admin importa', async () => {
    config.providers.importPolicy = 'admin';
    assert.equal((await get('/v1/providers', ana)).json().canImport, false);
    routes.set('https://gutendex.com/books/7', () => json(gutendexBook(7, 'Admin')));
    routes.set('https://www.gutenberg.org/ebooks/7.epub.images', () => bytes(Buffer.concat([EPUB, Buffer.from('7')]), 'application/epub+zip'));
    assert.equal((await post('/v1/providers/gutenberg/import', { ref: '7' }, ana)).statusCode, 403);
    assert.equal((await post('/v1/providers/gutenberg/import', { ref: '7' }, admin)).statusCode, 201);
    config.providers.importPolicy = 'users';
  });

  test('o proxy de capa só atende hosts da própria fonte', async () => {
    const ok = await get(`/v1/providers/gutenberg/cover?u=${encodeURIComponent('https://www.gutenberg.org/cache/epub/1/cover.jpg')}`, ana);
    assert.equal(ok.statusCode, 200);
    const nope = await get(`/v1/providers/gutenberg/cover?u=${encodeURIComponent('https://evil.example/x.jpg')}`, ana);
    assert.equal(nope.statusCode, 502);
    assert.equal(nope.json().error, 'blocked');
  });

  test('Open Library: mostra obras encontradas sem download público e importa edições públicas', async () => {
    routes.set('https://openlibrary.org/search.json', (u) => {
      assert.match(u.searchParams.get('q') ?? '', /^\(title:\(iracema\) OR author:\(iracema\)\)$/);
      assert.equal(u.searchParams.get('lang'), 'pt');
      return json({ numFound: 2, start: 0, docs: [
        {
          title: 'Iracema', author_name: ['José de Alencar'], ia: ['emprestimo-1', 'iracema00alen'], first_publish_year: 1865,
          editions: { docs: [
            { title: 'Iracema emprestado', ia: ['emprestimo-1'], ebook_access: 'borrowable' },
            { title: 'Iracema (edição pública)', ia: ['iracema00alen'], ebook_access: 'public', cover_i: 55, language: ['por'] },
          ] },
        },
        { key: '/works/OL123W', title: 'Iracema sem arquivo livre', ia: ['emprestimo-2'], editions: { docs: [{ ebook_access: 'borrowable', ia: ['emprestimo-2'] }] } },
      ] });
    });
    routes.set('https://archive.org/metadata/iracema00alen', () => json({ metadata: { title: 'Iracema', creator: 'José de Alencar', language: 'por', date: '1865' }, files: [{ name: 'iracema.epub', format: 'EPUB', size: '400' }] }));
    routes.set('https://archive.org/download/iracema00alen/iracema.epub', () => new Response(null, { status: 302, headers: { location: 'https://ia80123.us.archive.org/9/items/iracema00alen/iracema.epub' } }));
    routes.set('https://ia80123.us.archive.org/9/items/iracema00alen/iracema.epub', () => bytes(Buffer.concat([EPUB, Buffer.from('iracema')]), 'application/epub+zip'));
    const s = (await get('/v1/providers/openlibrary/search?q=iracema', ana)).json();
    assert.equal(s.items.length, 2);
    assert.equal(s.items[0].ref, 'iracema00alen');
    assert.equal(s.items[0].title, 'Iracema (edição pública)');
    assert.equal(s.items[0].language, 'por');
    assert.equal(s.items[1].ref, 'olwork:OL123W');
    assert.equal(s.items[1].canDownload, false);
    assert.deepEqual(s.items[1].formats, []);
    const unavailable = await post('/v1/providers/openlibrary/import', { ref: 'olwork:OL123W' }, ana);
    assert.equal(unavailable.statusCode, 422);
    assert.equal(unavailable.json().error, 'no_file');
    const searchCalls = calls.filter((url) => url.includes('openlibrary.org/search.json')).length;
    const cached = (await get('/v1/providers/openlibrary/search?q=iracema', bia)).json();
    assert.deepEqual(cached, s);
    assert.equal(calls.filter((url) => url.includes('openlibrary.org/search.json')).length, searchCalls);
    const r = await post('/v1/providers/openlibrary/import', { ref: 'iracema00alen' }, ana);
    assert.equal(r.statusCode, 201);
    assert.equal(r.json().book.title, 'Iracema');
    assert.equal(r.json().book.source, 'openlibrary');
  });

  test('Open Library: recusa importar item restrito antes de solicitar qualquer arquivo', async () => {
    const metadata = (extra: object) => json({
      metadata: { title: 'Restrito', 'access-restricted-item': 'true' },
      files: [{ name: 'publicado.epub', format: 'EPUB' }],
      ...extra,
    });
    routes.set('https://archive.org/metadata/restrito01', () => metadata({}));
    routes.set('https://archive.org/metadata/restrito02', () => metadata({ metadata: { title: 'Oculto' }, is_dark: true }));
    for (const ref of ['restrito01', 'restrito02']) {
      const r = await post('/v1/providers/openlibrary/import', { ref }, ana);
      assert.equal(r.statusCode, 422);
      assert.equal(r.json().error, 'no_file');
      assert.equal(calls.some((url) => url.includes(`/download/${ref}/`)), false);
    }
  });

  test('Open Library: usa PDF público como alternativa a EPUB indisponível, inválido ou acima do limite', async () => {
    for (const [ref, epubSize] of [['fallback404', '400'], ['fallbackhtml', '400'], ['fallbacksize', '2000000']]) {
      routes.set(`https://archive.org/metadata/${ref}`, () => json({
        metadata: { title: 'Clássico', mediatype: 'texts', 'access-restricted-item': 'false' },
        files: [{ name: 'livro.epub', format: 'EPUB', size: epubSize }, { name: 'livro.pdf', format: 'Text PDF' }],
      }));
      routes.set(`https://archive.org/download/${ref}/livro.epub`, () => ref === 'fallbackhtml'
        ? new Response('<html>Arquivo indisponível</html>') : new Response(null, { status: 404 }));
      routes.set(`https://archive.org/download/${ref}/livro.pdf`, () => bytes(Buffer.concat([PDF, Buffer.from(ref)]), 'application/pdf'));
      const r = await post('/v1/providers/openlibrary/import', { ref }, bia);
      assert.equal(r.statusCode, 201);
      assert.equal(r.json().book.format, 'pdf');
      assert.equal(calls.includes(`https://archive.org/download/${ref}/livro.epub`), ref !== 'fallbacksize');
    }
  });

  test('OPDS do admin: busca com o endereço de busca do feed e importa pelo ref', async () => {
    const feed = (entries: string) => new Response(`<feed xmlns="http://www.w3.org/2005/Atom"><link rel="search" type="application/atom+xml" href="/opds/search?q={searchTerms}"/>${entries}</feed>`);
    const entry = `<entry><title>Do Calibre</title><author><name>Rui</name></author><link rel="http://opds-spec.org/acquisition" type="application/pdf" href="/get/1.pdf"/></entry>`;
    routes.set('http://192.168.1.50:8080/opds', () => feed(''));
    routes.set('http://192.168.1.50:8080/opds/search', (u) => feed(u.searchParams.get('q') === 'calibre' ? entry : ''));
    routes.set('http://192.168.1.50:8080/get/1.pdf', () => bytes(PDF, 'application/pdf'));
    const s = (await get('/v1/providers/casa/search?q=calibre', ana)).json();
    assert.equal(s.items.length, 1);
    const r = await post('/v1/providers/casa/import', { ref: s.items[0].ref }, ana);
    assert.equal(r.statusCode, 201);
    assert.equal(r.json().book.format, 'pdf');
    // um ref forjado apontando para outro host continua preso à lista
    const forged = Buffer.from(JSON.stringify({ t: 'X', a: '', l: '', f: [['epub', 'http://169.254.169.254/latest/meta-data']] })).toString('base64url');
    const bad = await post('/v1/providers/casa/import', { ref: forged }, ana);
    assert.equal(bad.statusCode, 502);
    assert.equal(bad.json().error, 'blocked');
  });

  test('duas contas importando o mesmo livro ao mesmo tempo recebem o mesmo item', { timeout: 5000 }, async () => {
    const ref = '12';
    const route = '/v1/providers/gutenberg/import';
    const root = path.join(dir, 'library');
    const before = new Set(fs.readdirSync(root));
    routes.set('https://gutendex.com/books/12', () => json(gutendexBook(12, 'Livro em paralelo')));
    routes.set('https://www.gutenberg.org/ebooks/12.epub.images', () => bytes(Buffer.concat([EPUB, Buffer.from('12')])));

    let first = true;
    const both = Promise.withResolvers<void>();
    routes.set('https://www.gutenberg.org/cache/epub/12/cover.jpg', async () => {
      if (first) first = false;
      else both.resolve();
      await both.promise;
      return bytes(JPEG, 'image/jpeg');
    });

    const results = await Promise.all([post(route, { ref }, ana), post(route, { ref }, bia)]);
    assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 201]);
    const id = results[0].json().book.id;
    assert.equal(results[1].json().book.id, id);
    assert.deepEqual(fs.readdirSync(root).filter((f) => !before.has(f)).sort(), [id, `${id}.cover`]);
  });

  test('fonte que falha vira erro claro, não queda', async () => {
    routes.delete('https://gutendex.com/books');
    const r = await get('/v1/providers/gutenberg/search?q=x', ana);
    assert.equal(r.statusCode, 502);
    assert.equal(r.json().error, 'provider');
  });
});

describe('publicar no catálogo e remover', () => {
  const multipart = (filename: string, content: Buffer) => {
    const b = '----lumelib';
    return {
      payload: Buffer.concat([Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`), content, Buffer.from(`\r\n--${b}--\r\n`)]),
      headers: { authorization: `Bearer ${bia}`, 'content-type': `multipart/form-data; boundary=${b}` },
    };
  };
  let publishedId = '';

  test('quem enviou um livro ao próprio espaço pode publicá-lo para todos; repetido não duplica', async () => {
    const book = Buffer.concat([PDF, Buffer.from('meu pdf')]);
    const up = await app.inject({ method: 'PUT', url: '/v1/files/bk_meu', ...multipart('meu-livro.pdf', book) });
    assert.equal(up.statusCode, 201);
    const thumb = `data:image/jpeg;base64,${JPEG.toString('base64')}`;
    const r = await post('/v1/library/publish', { bookId: 'bk_meu', title: 'Meu livro', author: 'Bia', genre: 'Teste', thumb }, bia);
    assert.equal(r.statusCode, 201);
    publishedId = r.json().book.id;
    assert.equal(r.json().book.source, 'upload');
    assert.equal(r.json().book.hasCover, true);
    assert.equal(r.json().book.format, 'pdf');
    assert.equal((await get(`/v1/library/${publishedId}/file`, ana)).rawPayload.length, book.length); // outra conta baixa
    const again = await post('/v1/library/publish', { bookId: 'bk_meu', title: 'Meu livro' }, bia);
    assert.equal(again.statusCode, 200);
    assert.equal(again.json().created, false);
  });

  test('publicar exige o arquivo no servidor, formato válido e dados válidos', async () => {
    assert.equal((await post('/v1/library/publish', { bookId: 'bk_nada', title: 'X' }, bia)).statusCode, 404);
    assert.equal((await post('/v1/library/publish', { bookId: 'bk_meu' }, bia)).statusCode, 400);
    assert.equal((await post('/v1/library/publish', { bookId: '../x', title: 'X' }, bia)).statusCode, 400);
    await app.inject({ method: 'PUT', url: '/v1/files/bk_html', ...multipart('falso.pdf', Buffer.from('<html>não sou pdf</html>')) });
    assert.equal((await post('/v1/library/publish', { bookId: 'bk_html', title: 'Falso' }, bia)).statusCode, 415);
  });

  test('só o admin ou quem publicou remove do catálogo; o arquivo sai do disco', async () => {
    assert.equal((await del(`/v1/library/${publishedId}`, ana)).statusCode, 403);
    assert.equal((await del(`/v1/library/${publishedId}`, bia)).statusCode, 200);
    assert.equal((await get(`/v1/library/${publishedId}`, bia)).statusCode, 404);
    assert.equal(fs.existsSync(path.join(dir, 'library', publishedId)), false);
    const other = (await get('/v1/library', ana)).json().books[0].id as string;
    assert.equal((await del(`/v1/library/${other}`, admin)).statusCode, 200); // o admin remove qualquer um
  });

  test('o backup inclui o catálogo', async () => {
    const remaining = (await get('/v1/library', ana)).json().total;
    assert.ok(remaining > 0);
    const db = (app as unknown as { db: Parameters<typeof runBackup>[0] }).db;
    const info = await runBackup(db, config);
    const dest = path.join(config.backup.dir, info.name, 'library');
    assert.ok(fs.existsSync(dest), 'pasta library no backup');
    assert.ok(fs.readdirSync(dest).length >= remaining);
  });
});
