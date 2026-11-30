import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { booksFeed, escapeXml, openSearchXml, rootFeed } from '../src/library/opdsFeed.js';

const EPUB = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(26), Buffer.from('mimetype'), Buffer.from('application/epub+zip'), Buffer.alloc(300, 7)]);

const basic = (u: string, p: string) => ({ authorization: `Basic ${Buffer.from(`${u}:${p}`).toString('base64')}` });

describe('montagem do feed OPDS', () => {
  const book = (over: Record<string, unknown> = {}) => ({
    id: 'lb_0123456789abcdef', title: 'Dom & "Casmurro" <1>', author: 'Machado', description: 'Um clássico', language: 'pt', genre: 'Romance',
    format: 'epub' as const, filename: 'dom.epub', size: 10, sha256: 'x', hasCover: true, source: 'upload', addedAt: 1_700_000_000_000, addedByName: null, mine: false, ...over,
  });
  const page = { q: '', offset: 0, limit: 30, total: 1, now: 0 };

  test('escapa XML e remove caracteres de controle', () => {
    assert.equal(escapeXml('a & b < c > "d"'), 'a &amp; b &lt; c &gt; &quot;d&quot;');
    assert.equal(escapeXml('a\u0000b\u0008c'), 'abc');
  });

  test('entrada tem título escapado, download, capa e miniatura', () => {
    const xml = booksFeed([book()], page);
    assert.ok(xml.includes('<title>Dom &amp; &quot;Casmurro&quot; &lt;1&gt;</title>'));
    assert.ok(xml.includes('rel="http://opds-spec.org/acquisition" href="/opds/books/lb_0123456789abcdef/file" type="application/epub+zip"'));
    assert.ok(xml.includes('rel="http://opds-spec.org/image/thumbnail"'));
    assert.ok(!xml.includes('rel="next"'));
  });

  test('sem capa não anuncia imagem; PDF e CBZ têm o tipo certo', () => {
    assert.ok(!booksFeed([book({ hasCover: false })], page).includes('opds-spec.org/image'));
    assert.ok(booksFeed([book({ format: 'pdf' })], page).includes('type="application/pdf"'));
    assert.ok(booksFeed([book({ format: 'cbz' })], page).includes('application/vnd.comicbook+zip'));
  });

  test('paginação: próxima e anterior conservam a busca', () => {
    const xml = booksFeed([book()], { q: 'dom casmurro', offset: 30, limit: 30, total: 100, now: 0 });
    assert.ok(xml.includes('rel="next" href="/opds/books?q=dom+casmurro&amp;offset=60"'));
    assert.ok(xml.includes('rel="previous" href="/opds/books?q=dom+casmurro"'));
    assert.ok(xml.includes('<os:totalResults>100</os:totalResults>'));
  });

  test('raiz e descrição de busca', () => {
    assert.ok(rootFeed(0).includes('href="/opds/books"'));
    assert.ok(openSearchXml().includes('template="/opds/books?q={searchTerms}"'));
  });
});

describe('servidor OPDS', () => {
  let app: FastifyInstance;
  let off: FastifyInstance;
  let dir: string;
  let dirOff: string;
  const bookId = 'lb_0123456789abcdef';

  const make = async (opdsServer: boolean) => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-opds-'));
    const built = await buildApp({ dataDir: d, opdsServer, registration: 'open', backup: { enabled: false, hour: 4, keep: 2, dir: path.join(d, 'b') } }, { logger: false });
    await built.app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ username: 'ana', password: 'senha-forte-1' }),
    });
    return { app: built.app, dir: d };
  };

  before(async () => {
    ({ app, dir } = await make(true));
    ({ app: off, dir: dirOff } = await make(false));

    const tmp = path.join(dir, 'in.tmp');
    fs.writeFileSync(tmp, EPUB);
    app.library.insert(
      {
        id: bookId, title: 'Dom & Casmurro', author: 'Machado de Assis', description: '', language: 'pt', genre: 'Ficção & prosa', format: 'epub',
        filename: 'dom.epub', mime: 'application/epub+zip', size: EPUB.length, sha256: createHash('sha256').update(EPUB).digest('hex'),
        source: 'upload', source_ref: null, added_by: null,
      },
      tmp,
      null,
    );
  });
  after(async () => {
    await app.close();
    await off.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(dirOff, { recursive: true, force: true });
  });

  test('vem desligado por padrão', async () => {
    assert.equal(loadConfig({}).opdsServer, false);
    assert.equal(loadConfig({ LUME_OPDS_SERVER: 'true' }).opdsServer, true);
    assert.equal((await off.inject({ method: 'GET', url: '/opds', headers: basic('ana', 'senha-forte-1') })).statusCode, 404);
  });

  test('sem login pede usuário e senha (Basic)', async () => {
    const r = await app.inject({ method: 'GET', url: '/opds' });
    assert.equal(r.statusCode, 401);
    assert.match(String(r.headers['www-authenticate']), /^Basic realm="Lume"/);
  });

  test('senha errada e usuário que não existe dão 401', async () => {
    assert.equal((await app.inject({ method: 'GET', url: '/opds', headers: basic('ana', 'errada') })).statusCode, 401);
    assert.equal((await app.inject({ method: 'GET', url: '/opds', headers: basic('ninguem', 'x') })).statusCode, 401);
    assert.equal((await app.inject({ method: 'GET', url: '/opds', headers: { authorization: 'Basic ###' } })).statusCode, 401);
  });

  test('com login: raiz, lista, busca, download e capa ausente', async () => {
    const h = basic('ana', 'senha-forte-1');
    const root = await app.inject({ method: 'GET', url: '/opds', headers: h });
    assert.equal(root.statusCode, 200);
    assert.match(String(root.headers['content-type']), /application\/atom\+xml/);

    const list = await app.inject({ method: 'GET', url: '/opds/books', headers: h });
    assert.ok(list.body.includes('Dom &amp; Casmurro'));
    assert.ok(list.body.includes(`/opds/books/${bookId}/file`));

    const hit = await app.inject({ method: 'GET', url: '/opds/books?q=machado', headers: h });
    assert.ok(hit.body.includes('Dom &amp; Casmurro'));
    const miss = await app.inject({ method: 'GET', url: '/opds/books?q=zzzz', headers: h });
    assert.ok(!miss.body.includes('<entry>'));

    const file = await app.inject({ method: 'GET', url: `/opds/books/${bookId}/file`, headers: h });
    assert.equal(file.statusCode, 200);
    assert.deepEqual(file.rawPayload, EPUB);

    assert.equal((await app.inject({ method: 'GET', url: `/opds/books/${bookId}/cover`, headers: h })).statusCode, 404);
    assert.equal((await app.inject({ method: 'GET', url: '/opds/books/lb_ffffffffffffffff/file', headers: h })).statusCode, 404);
    assert.equal((await app.inject({ method: 'GET', url: '/opds/books/..%2F..%2Fetc%2Fpasswd/file', headers: h })).statusCode, 404);
  });

  test('link revogável percorre o catálogo e baixa por intervalo sem acessar dados privados', async () => {
    const login = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { username: 'ana', password: 'senha-forte-1' } });
    const ana = { authorization: `Bearer ${login.json().token}` };
    const register = await app.inject({
      method: 'POST', url: '/v1/auth/register', payload: { username: 'bia', password: 'senha-forte-2' },
    });
    assert.equal(register.statusCode, 201);
    const bia = { authorization: `Bearer ${register.json().token}` };
    const privateId = 'livro-privado';
    const fileBody = Buffer.concat([
      Buffer.from('--lume\r\nContent-Disposition: form-data; name="file"; filename="privado.epub"\r\nContent-Type: application/epub+zip\r\n\r\n'),
      EPUB, Buffer.from('\r\n--lume--\r\n'),
    ]);
    const uploaded = await app.inject({ method: 'PUT', url: `/v1/files/${privateId}`,
      headers: { ...bia, 'content-type': 'multipart/form-data; boundary=lume' }, payload: fileBody });
    assert.equal(uploaded.statusCode, 201);

    const endpoint = '/v1/opds/token';
    assert.equal((await app.inject({ url: '/v1/opds' })).statusCode, 401);
    assert.equal((await app.inject({ method: 'PUT', url: endpoint })).statusCode, 401);
    const created = await app.inject({ method: 'PUT', url: endpoint, headers: ana });
    assert.equal(created.statusCode, 200);
    assert.equal(created.headers['cache-control'], 'no-store');
    const { token } = created.json();
    const stored = app.db.prepare('SELECT token_hash FROM opds_tokens').get() as { token_hash: string };
    assert.equal(stored.token_hash, createHash('sha256').update(token).digest('hex'));
    const href = (path: string, query = '') => `/v1/opds${path}?token=${token}${query}`;

    const root = await app.inject(href(''));
    assert.equal(root.statusCode, 200);
    assert.equal(root.headers['referrer-policy'], 'no-referrer');
    assert.ok(root.body.includes(href('/authors')));
    const authors = await app.inject(href('/authors'));
    assert.ok(authors.body.includes('/v1/opds/books?author=Machado%20de%20Assis&amp;token='));
    const genres = await app.inject(href('/genres'));
    assert.ok(genres.body.includes('<title>Ficção &amp; prosa</title>'));
    const query = await app.inject(href('/opensearch.xml'));
    assert.ok(query.body.includes('/v1/opds/search?q={searchTerms}&amp;token='));
    const result = await app.inject(href('/search', '&q=machado&author=Machado%20de%20Assis'));
    assert.equal(result.statusCode, 200);
    assert.ok(result.body.includes(href(`/books/${bookId}/file`)));
    assert.ok(!result.body.includes(privateId));
    const miss = await app.inject(href('/books', '&author=Outro'));
    assert.ok(!miss.body.includes('<entry>'));
    const range = await app.inject({ url: href(`/books/${bookId}/file`), headers: { range: 'bytes=0-7' } });
    assert.equal(range.statusCode, 206);
    assert.deepEqual(range.rawPayload, EPUB.subarray(0, 8));
    const meta = await app.inject({ url: endpoint, headers: ana });
    assert.ok(meta.json().token.lastUsedAt);
    assert.ok(!meta.body.includes(token));
    assert.equal((await app.inject({ url: endpoint, headers: bia })).json().token, null);
    assert.equal((await app.inject({ url: `/v1/files/${privateId}?token=${token}` })).statusCode, 401);
    assert.equal((await app.inject({ url: '/v1/me', headers: { authorization: `Bearer ${token}` } })).statusCode, 401);
    assert.equal((await app.inject(href(`/books/${privateId}/file`))).statusCode, 404);
    assert.equal((await app.inject({ method: 'DELETE', url: endpoint, headers: bia })).statusCode, 204);
    assert.equal((await app.inject(href(''))).statusCode, 200);
    const rotated = (await app.inject({ method: 'PUT', url: endpoint, headers: ana })).json().token;
    assert.equal((await app.inject(href(''))).statusCode, 401);
    assert.equal((await app.inject(`/v1/opds?token=${rotated}`)).statusCode, 200);
    assert.equal((await app.inject({ method: 'DELETE', url: endpoint, headers: ana })).statusCode, 204);
    assert.equal((await app.inject(`/v1/opds?token=${rotated}`)).statusCode, 401);
  });

  test('depois de 10 tentativas erradas o IP espera (e nem a senha certa passa)', async () => {
    let last = 0;
    for (let i = 0; i < 12; i++) {
      last = (await app.inject({ method: 'GET', url: '/opds', headers: basic('ana', `errada-${i}`), remoteAddress: '203.0.113.9' })).statusCode;
    }
    assert.equal(last, 429);
    const ok = await app.inject({ method: 'GET', url: '/opds', headers: basic('ana', 'senha-forte-1'), remoteAddress: '203.0.113.9' });
    assert.equal(ok.statusCode, 429);
    // outro IP não é afetado
    const other = await app.inject({ method: 'GET', url: '/opds', headers: basic('ana', 'senha-forte-1'), remoteAddress: '203.0.113.10' });
    assert.equal(other.statusCode, 200);
  });
});
