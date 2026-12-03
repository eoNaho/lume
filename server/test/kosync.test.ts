import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import type { DB } from '../src/db.js';
import { partialMd5OfBuffer } from '../src/kosync/partialMd5.js';

const EPUB = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(26), Buffer.from('mimetype'), Buffer.from('application/epub+zip'), Buffer.alloc(9000, 7)]);
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(9000, 9)]);
const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

describe('kosync (KOReader)', () => {
  let app: FastifyInstance;
  let db: DB;
  let dir: string;
  let token = '';
  let userId = '';

  const bearer = (t = token) => ({ authorization: `Bearer ${t}`, 'content-type': 'application/json' });
  const ko = (pass = 'senha-do-koreader', user = 'ana') => ({ 'x-auth-user': user, 'x-auth-key': md5(pass), accept: 'application/vnd.koreader.v1+json', 'content-type': 'application/json' });
  const push = (docs: { collection: string; id: string; data: unknown; updatedAt: number }[]) =>
    app.inject({ method: 'POST', url: '/v1/sync/push', headers: bearer(), payload: JSON.stringify({ docs: docs.map((d) => ({ collection: d.collection, id: d.id, json: JSON.stringify(d.data), updatedAt: d.updatedAt, deleted: false })) }) });
  const pullProgress = async (bookId: string) => {
    const r = (await app.inject({ method: 'GET', url: '/v1/sync/pull', headers: bearer() })).json() as { docs: { collection: string; id: string; json: string }[] };
    const d = r.docs.find((x) => x.collection === 'progress' && x.id === bookId);
    return d ? (JSON.parse(d.json) as { read: number; lastReadAt: number }) : undefined;
  };
  /** Arquivo pessoal do livro, como o upload deixaria. */
  const ownFile = (bookId: string, bytes: Buffer) => {
    const folder = path.join(dir, 'files', userId);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, bookId), bytes);
    db.prepare('INSERT INTO files (user_id, book_id, filename, mime, size, sha256, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(userId, bookId, `${bookId}.bin`, 'application/octet-stream', bytes.length, sha(bytes), Date.now());
  };

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-kosync-'));
    ({ app, db } = await buildApp({ dataDir: dir, backup: { enabled: false, hour: 4, keep: 2, dir: path.join(dir, 'b') } }, { logger: false }));
    const reg = await app.inject({ method: 'POST', url: '/v1/auth/register', headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ username: 'ana', password: 'senha-forte-1' }) });
    token = reg.json().token;
    userId = reg.json().user.id;
  });
  after(async () => {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('sem senha do KOReader definida, ninguém entra; criar conta pelo KOReader é recusado', async () => {
    assert.equal((await app.inject({ method: 'GET', url: '/kosync/users/auth', headers: ko() })).statusCode, 401);
    assert.equal((await app.inject({ method: 'POST', url: '/kosync/users/create', headers: ko(), payload: '{}' })).statusCode, 403);
  });

  test('o app define a senha do KOReader; senha curta é recusada', async () => {
    assert.equal((await app.inject({ method: 'PUT', url: '/v1/kosync/key', headers: bearer(), payload: JSON.stringify({ password: 'curta' }) })).statusCode, 400);
    assert.equal((await app.inject({ method: 'PUT', url: '/v1/kosync/key', headers: bearer(), payload: JSON.stringify({ password: 'senha-do-koreader' }) })).statusCode, 200);
    const status = (await app.inject({ method: 'GET', url: '/v1/kosync/key', headers: { authorization: `Bearer ${token}` } })).json();
    assert.equal(status.enabled, true);
    assert.equal(status.username, 'ana');
    assert.equal((await app.inject({ method: 'GET', url: '/kosync/users/auth', headers: ko() })).json().authorized, 'OK');
    // a senha do Lume não serve no KOReader, e vice-versa
    assert.equal((await app.inject({ method: 'GET', url: '/kosync/users/auth', headers: ko('senha-forte-1') })).statusCode, 401);
  });

  test('KOReader → Lume: a porcentagem vira o progresso do livro (arquivo pessoal)', async () => {
    await push([{ collection: 'books', id: 'bk1', data: { id: 'bk1', title: 'EPUB', pages: 200, read: 0, format: 'epub' }, updatedAt: 1000 }]);
    ownFile('bk1', EPUB);
    const doc = partialMd5OfBuffer(EPUB);
    const put = await app.inject({ method: 'PUT', url: '/kosync/syncs/progress', headers: ko(), payload: JSON.stringify({ document: doc, progress: '/body/DocFragment[3]/body/p[2]', percentage: 0.25, device: 'Kobo', device_id: 'k1' }) });
    assert.equal(put.statusCode, 200);
    assert.equal(put.json().document, doc);
    assert.equal((await pullProgress('bk1'))?.read, 50);

    // no EPUB o KOReader recebe de volta a própria posição (xpointer)
    const got = (await app.inject({ method: 'GET', url: `/kosync/syncs/progress/${doc}`, headers: ko() })).json();
    assert.equal(got.progress, '/body/DocFragment[3]/body/p[2]');
    assert.equal(got.device, 'Kobo');
  });

  test('Lume → KOReader: em PDF, a página lida no Lume mais recente vai para o KOReader', async () => {
    ownFile('bk2', PDF);
    const doc = partialMd5OfBuffer(PDF);
    await app.inject({ method: 'PUT', url: '/kosync/syncs/progress', headers: ko(), payload: JSON.stringify({ document: doc, progress: '10', percentage: 0.1, device: 'Kobo', device_id: 'k1' }) });
    const later = Date.now() + 60_000;
    await push([
      { collection: 'books', id: 'bk2', data: { id: 'bk2', title: 'PDF', pages: 100, read: 0, format: 'pdf' }, updatedAt: later },
      { collection: 'progress', id: 'bk2', data: { id: 'bk2', read: 42, lastReadAt: later }, updatedAt: later },
    ]);
    const got = (await app.inject({ method: 'GET', url: `/kosync/syncs/progress/${doc}`, headers: ko() })).json();
    assert.equal(got.progress, '42');
    assert.equal(got.percentage, 0.42);
    assert.equal(got.device, 'Lume');
  });

  test('livro do catálogo compartilhado é reconhecido pelo libraryId', async () => {
    const tmp = path.join(dir, 'lib.tmp');
    // diferente logo no início: o MD5 parcial do KOReader só lê alguns trechos do arquivo
    const bytes = Buffer.concat([EPUB.subarray(0, 100), Buffer.from('catalogo'), EPUB.subarray(100)]);
    fs.writeFileSync(tmp, bytes);
    app.library.insert(
      { id: 'lb_0123456789abcdef', title: 'Cat', author: '', description: '', language: '', genre: '', format: 'epub', filename: 'c.epub', mime: 'application/epub+zip', size: bytes.length, sha256: sha(bytes), source: 'upload', source_ref: null, added_by: null },
      tmp,
      null,
    );
    await push([{ collection: 'books', id: 'bk3', data: { id: 'bk3', title: 'Cat', pages: 10, read: 0, format: 'epub', libraryId: 'lb_0123456789abcdef' }, updatedAt: 2000 }]);
    await app.inject({ method: 'PUT', url: '/kosync/syncs/progress', headers: ko(), payload: JSON.stringify({ document: partialMd5OfBuffer(bytes), progress: 'x', percentage: 0.5, device: 'K', device_id: 'k' }) });
    assert.equal((await pullProgress('bk3'))?.read, 5);
  });

  test('documento desconhecido: guarda para outros KOReader e responde {} quando não há nada', async () => {
    const unknown = 'a'.repeat(32);
    assert.deepEqual((await app.inject({ method: 'GET', url: `/kosync/syncs/progress/${unknown}`, headers: ko() })).json(), {});
    await app.inject({ method: 'PUT', url: '/kosync/syncs/progress', headers: ko(), payload: JSON.stringify({ document: unknown, progress: '7', percentage: 0.07, device: 'K', device_id: 'k' }) });
    assert.equal((await app.inject({ method: 'GET', url: `/kosync/syncs/progress/${unknown}`, headers: ko() })).json().progress, '7');
    assert.equal((await app.inject({ method: 'GET', url: '/kosync/syncs/progress/nao-e-md5', headers: ko() })).statusCode, 400);
    assert.equal((await app.inject({ method: 'PUT', url: '/kosync/syncs/progress', headers: ko(), payload: JSON.stringify({ document: unknown, progress: '1', percentage: 2 }) })).statusCode, 400);
  });

  test('desativar a senha do KOReader corta o acesso', async () => {
    await app.inject({ method: 'DELETE', url: '/v1/kosync/key', headers: { authorization: `Bearer ${token}` } });
    assert.equal((await app.inject({ method: 'GET', url: '/kosync/users/auth', headers: ko() })).statusCode, 401);
  });

  test('depois de 10 tentativas erradas o IP espera', async () => {
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await app.inject({ method: 'GET', url: '/kosync/users/auth', headers: ko(`errada-${i}`), remoteAddress: '203.0.113.50' })).statusCode;
    assert.equal(last, 429);
  });
});
