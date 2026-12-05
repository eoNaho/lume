import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { runBackup } from '../src/backup.js';
import { storageKind } from '../src/routes/admin.js';
import { totpCode } from '../src/security.js';
import type { Config } from '../src/config.js';
import type { DB } from '../src/db.js';

let app: FastifyInstance;
let db: DB;
let config: Config;
let dir: string;

const json = (token?: string) => ({ ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' });
const post = (url: string, body: unknown, token?: string) => app.inject({ method: 'POST', url, headers: json(token), payload: JSON.stringify(body) });
const get = (url: string, token?: string, headers: Record<string, string> = {}) =>
  app.inject({ method: 'GET', url, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });

function multipart(filename: string, content: Buffer) {
  const boundary = '----lumetest';
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { payload: Buffer.concat([head, content, tail]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

const doc = (collection: string, id: string, data: object, updatedAt: number, deleted = false) => ({
  collection,
  id,
  json: JSON.stringify(data),
  updatedAt,
  deleted,
});



let admin = '';
let ana = '';
let adminId = '';

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-test-'));
  ({ app, db, config } = await buildApp({ dataDir: dir, backup: { enabled: false, hour: 4, keep: 2, dir: path.join(dir, 'backups') }, quotaBytes: 0 }, { logger: false }));
});
after(async () => {
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('contas', () => {
  test('o primeiro cadastro vira admin e não precisa de convite', async () => {
    const info = (await get('/v1/info')).json();
    assert.equal(info.needsFirstUser, true);
    const r = await post('/v1/auth/register', { username: 'naho', password: 'senha-forte-1', displayName: 'Naho' });
    assert.equal(r.statusCode, 201);
    admin = r.json().token;
    adminId = r.json().user.id;
    assert.equal(r.json().user.isAdmin, true);
  });

  test('segundo cadastro exige convite; convite vale uma vez', async () => {
    assert.equal((await post('/v1/auth/register', { username: 'ana', password: 'senha-forte-2' })).statusCode, 403);
    const inv = (await post('/v1/admin/invites', {}, admin)).json().code as string;
    const ok = await post('/v1/auth/register', { username: 'ana', password: 'senha-forte-2', displayName: 'Ana', invite: inv });
    assert.equal(ok.statusCode, 201);
    assert.equal(ok.json().user.isAdmin, false);
    ana = ok.json().token;
    assert.equal((await post('/v1/auth/register', { username: 'bia', password: 'senha-forte-3', invite: inv })).statusCode, 403);
  });

  test('usuário repetido e senha curta são recusados', async () => {
    const inv = (await post('/v1/admin/invites', {}, admin)).json().code;
    assert.equal((await post('/v1/auth/register', { username: 'NAHO', password: 'senha-forte-9', invite: inv })).statusCode, 409);
    assert.equal((await post('/v1/auth/register', { username: 'zed', password: 'curta', invite: inv })).statusCode, 400);
  });

  test('login, senha errada, rota protegida, logout', async () => {
    assert.equal((await post('/v1/auth/login', { username: 'naho', password: 'errada' })).statusCode, 401);
    assert.equal((await post('/v1/auth/login', { username: 'ninguem', password: 'qualquer-coisa' })).statusCode, 401);
    const l = await post('/v1/auth/login', { username: 'Naho', password: 'senha-forte-1', deviceName: 'Pixel' });
    assert.equal(l.statusCode, 200);
    const t = l.json().token;
    assert.equal((await get('/v1/me', t)).statusCode, 200);
    assert.equal((await get('/v1/me')).statusCode, 401);
    await post('/v1/auth/logout', {}, t);
    assert.equal((await get('/v1/me', t)).statusCode, 401);
  });

  test('só o hash do token fica no banco', () => {
    const rows = db.prepare('SELECT token_hash FROM sessions').all() as { token_hash: string }[];
    assert.ok(rows.every((r) => r.token_hash.length === 64 && r.token_hash !== admin));
  });

  test('não-admin não acessa rotas de admin', async () => {
    assert.equal((await post('/v1/admin/invites', {}, ana)).statusCode, 403);
  });

  test('trocar senha derruba os outros aparelhos', async () => {
    const other = (await post('/v1/auth/login', { username: 'ana', password: 'senha-forte-2' })).json().token;
    const r = await post('/v1/me/password', { current: 'senha-forte-2', next: 'nova-senha-22' }, ana);
    assert.equal(r.statusCode, 200);
    assert.equal((await get('/v1/me', other)).statusCode, 401);
    assert.equal((await get('/v1/me', ana)).statusCode, 200);
    assert.equal((await post('/v1/auth/login', { username: 'ana', password: 'nova-senha-22' })).statusCode, 200);
  });

  test('desativar usuário derruba a sessão', async () => {
    const inv = (await post('/v1/admin/invites', {}, admin)).json().code;
    const u = (await post('/v1/auth/register', { username: 'temp', password: 'senha-forte-4', invite: inv })).json();
    const r = await app.inject({ method: 'PATCH', url: `/v1/admin/users/${u.user.id}`, headers: json(admin), payload: JSON.stringify({ disabled: true }) });
    assert.equal(r.statusCode, 200);
    assert.equal((await get('/v1/me', u.token)).statusCode, 401);
    assert.equal((await post('/v1/auth/login', { username: 'temp', password: 'senha-forte-4' })).statusCode, 401);
  });
});

describe('totp e recuperação de senha', () => {
  test('login pede código; senha errada no código; admin redefine e desliga o totp', async () => {
    const inv = (await post('/v1/admin/invites', {}, admin)).json().code;
    const u = await post('/v1/auth/register', { username: 'cia', password: 'senha-forte-5', invite: inv });
    assert.equal(u.statusCode, 201);
    let cia = u.json().token as string;
    const ciaId = u.json().user.id as string;

    const start = await post('/v1/me/totp/start', {}, cia);
    assert.equal(start.statusCode, 200);
    const secret = start.json().secret as string;
    assert.ok(secret.length >= 16);
    assert.equal((await post('/v1/me/totp/confirm', { code: totpCode(secret) }, cia)).statusCode, 200);

    const step1 = await post('/v1/auth/login', { username: 'cia', password: 'senha-forte-5' });
    assert.equal(step1.statusCode, 202);
    assert.equal(step1.json().totpRequired, true);
    const ticket = step1.json().ticket as string;
    assert.equal((await post('/v1/auth/login/totp', { ticket, code: '000000' })).statusCode, 401);
    const step2 = await post('/v1/auth/login/totp', { ticket, code: totpCode(secret), deviceName: 'Pixel' });
    assert.equal(step2.statusCode, 200);
    cia = step2.json().token;
    assert.equal(step2.json().user.totpEnabled, true);

    const people = (await get('/v1/admin/users', admin)).json().users as { id: string; totpEnabled: boolean }[];
    assert.equal(people.find((p) => p.id === ciaId)?.totpEnabled, true);

    const reset = await post(`/v1/admin/users/${ciaId}/password`, { password: 'senha-nova-88' }, admin);
    assert.equal(reset.statusCode, 200);
    assert.equal((await get('/v1/me', cia)).statusCode, 401);
    const after = await post('/v1/auth/login', { username: 'cia', password: 'senha-nova-88' });
    assert.equal(after.statusCode, 200);
    assert.equal(after.json().user.totpEnabled, false);
  });
});

describe('sincronização', () => {
  test('push e pull com cursor e paginação', async () => {
    const docs = Array.from({ length: 3 }, (_, i) => doc('notes', `n${i}`, { text: `nota ${i}` }, 1000 + i));
    const p = await post('/v1/sync/push', { docs }, admin);
    assert.deepEqual(p.json(), { accepted: 3, skipped: 0 });

    const first = (await get('/v1/sync/pull', admin)).json();
    assert.equal(first.docs.length, 3);
    assert.equal(first.hasMore, false);

    await post('/v1/sync/push', { docs: [doc('notes', 'n9', { text: 'nova' }, 2000)] }, admin);
    const next = (await get(`/v1/sync/pull?cursor=${first.cursor}`, admin)).json();
    assert.deepEqual(next.docs.map((d: any) => d.id), ['n9']);
  });

  test('último a escrever vence; versão mais velha é ignorada', async () => {
    await post('/v1/sync/push', { docs: [doc('notes', 'c', { v: 'novo' }, 5000)] }, admin);
    const r = await post('/v1/sync/push', { docs: [doc('notes', 'c', { v: 'velho' }, 4000)] }, admin);
    assert.deepEqual(r.json(), { accepted: 0, skipped: 1 });
    const all = (await get('/v1/sync/pull', admin)).json();
    assert.equal(JSON.parse(all.docs.find((d: any) => d.id === 'c').json).v, 'novo');
  });

  test('exclusão chega como marca (tombstone)', async () => {
    await post('/v1/sync/push', { docs: [doc('notes', 'c', {}, 6000, true)] }, admin);
    const all = (await get('/v1/sync/pull', admin)).json();
    assert.equal(all.docs.find((d: any) => d.id === 'c').deleted, true);
  });

  test('cada usuário só enxerga os próprios docs', async () => {
    const r = (await get('/v1/sync/pull', ana)).json();
    assert.equal(r.docs.length, 0);
  });

  test('JSON inválido no lote é pulado sem derrubar o resto', async () => {
    const bad = { collection: 'notes', id: 'x', json: '{nao-json', updatedAt: 1, deleted: false };
    const r = await post('/v1/sync/push', { docs: [bad, doc('notes', 'y', { ok: 1 }, 1)] }, admin);
    assert.deepEqual(r.json(), { accepted: 1, skipped: 1 });
  });

  test('um lembrete editado por outro aparelho chega ao primeiro e fica privado', async () => {
    const login = await post('/v1/auth/login', { username: 'naho', password: 'senha-forte-1', deviceName: 'Tablet' });
    assert.equal(login.statusCode, 200);
    const tablet = login.json().token;
    const col = 'reading-reminders';
    const first = { id: 'book-1', bookId: 'book-1', text: 'Primeira carta', position: { page: 7 }, updatedAt: 100 };
    const second = { ...first, text: 'Segunda carta', position: { page: 12, chapter: 'Capítulo III' }, updatedAt: 200 };
    const initialPush = await post('/v1/sync/push', { docs: [doc(col, first.id, first, 100)] }, admin);
    assert.equal(initialPush.json().accepted, 1);
    const initialPull = (await get('/v1/sync/pull', tablet)).json();
    assert.deepEqual(JSON.parse(initialPull.docs.find((d: { collection: string }) => d.collection === col).json), first);
    const secondPush = await post('/v1/sync/push', { docs: [doc(col, second.id, second, 200)] }, tablet);
    assert.equal(secondPush.json().accepted, 1);
    const update = (await get(`/v1/sync/pull?cursor=${initialPull.cursor}`, admin)).json();
    assert.deepEqual(JSON.parse(update.docs.find((d: { collection: string }) => d.collection === col).json), second);
    const other = (await get('/v1/sync/pull', ana)).json();
    assert.equal(other.docs.some((d: { collection: string }) => d.collection === col), false);
  });
});

describe('horas, metas, placar e feed', () => {
  const session = (day: string, bookId: string, minutes: number, deviceId?: string) =>
    doc('sessions', `${day}-${bookId}${deviceId ? '-' + deviceId : ''}`, { id: `${day}-${bookId}`, bookId, day, minutes, pages: minutes, ...(deviceId ? { deviceId } : {}) }, Date.now());

  before(async () => {
    await post(
      '/v1/sync/push',
      {
        docs: [
          session('2026-11-29', 'b1', 30, 'pixel'),
          session('2026-11-29', 'b1', 20, 'tablet'), // outro aparelho, mesmo dia e livro: soma
          session('2026-11-28', 'b1', 15, 'pixel'),
          session('2026-11-27', 'b2', 10, 'pixel'),
          session('2026-11-20', 'b2', 40, 'pixel'), // fora da sequência
          doc('settings', 'prefs', { dailyGoalMin: 30, yearGoalBooks: 12 }, 10),
          doc('books', 'b1', { title: 'Dom Casmurro', author: 'Machado', finishedAt: new Date('2026-11-28T12:00:00Z').getTime() }, 10),
        ],
      },
      admin,
    );
    await post('/v1/sync/push', { docs: [session('2026-11-29', 'b9', 5, 'pixel')] }, ana);
  });

  test('estatísticas: soma aparelhos, sequência e metas', async () => {
    const s = (await get('/v1/stats/me?today=2026-11-29', admin)).json();
    assert.equal(s.todayMinutes, 50);
    assert.equal(s.streak, 3);
    assert.equal(s.longestStreak, 3);
    assert.equal(s.weekMinutes, 50 + 15 + 10);
    assert.equal(s.totalMinutes, 50 + 15 + 10 + 40);
    assert.equal(s.goals.dailyMinutes, 30);
    assert.equal(s.booksFinishedThisYear, 1);
    assert.equal(s.last30.length, 30);
  });

  test('sequência não quebra enquanto o dia de hoje não acabou', async () => {
    const s = (await get('/v1/stats/me?today=2026-11-30', admin)).json();
    assert.equal(s.streak, 2 + 1); // 29, 28, 27
  });

  test('apagar uma sessão remove da projeção', async () => {
    await post('/v1/sync/push', { docs: [doc('sessions', '2026-11-20-b2-pixel', { bookId: 'b2', day: '2026-11-20', deviceId: 'pixel' }, Date.now() + 5, true)] }, admin);
    const s = (await get('/v1/stats/me?today=2026-11-29', admin)).json();
    assert.equal(s.totalMinutes, 50 + 15 + 10);
  });

  test('placar ordena e respeita a privacidade', async () => {
    let lb = (await get('/v1/leaderboard?period=week&today=2026-11-29', admin)).json();
    assert.equal(lb.entries[0].displayName, 'Naho');
    assert.equal(lb.entries[0].minutes, 75);
    assert.ok(lb.entries.find((e: any) => e.username === 'ana'));

    await app.inject({ method: 'PATCH', url: '/v1/me', headers: json(ana), payload: JSON.stringify({ share: false }) });
    lb = (await get('/v1/leaderboard?period=week&today=2026-11-29', admin)).json();
    assert.equal(lb.entries.find((e: any) => e.username === 'ana'), undefined);
    const own = (await get('/v1/leaderboard?period=week&today=2026-11-29', ana)).json();
    assert.ok(own.entries.find((e: any) => e.me));
  });

  test('feed mostra livros terminados', async () => {
    const f = (await get('/v1/feed', admin)).json();
    assert.equal(f.items[0].type, 'book_finished');
    assert.equal(f.items[0].payload.title, 'Dom Casmurro');
  });
});

describe('arquivos', () => {
  const content = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));

  test('upload, lista, download completo e por faixa', async () => {
    const m = multipart('livro.epub', content);
    const up = await app.inject({ method: 'PUT', url: '/v1/files/b1', headers: { ...m.headers, authorization: `Bearer ${admin}` }, payload: m.payload });
    assert.equal(up.statusCode, 201);
    assert.equal(up.json().size, 5000);

    const list = (await get('/v1/files', admin)).json();
    assert.equal(list.files[0].bookId, 'b1');
    assert.equal(list.usedBytes, 5000);

    const full = await get('/v1/files/b1', admin);
    assert.equal(full.statusCode, 200);
    assert.ok(full.rawPayload.equals(content));
    assert.equal(full.headers['x-lume-sha256'], up.json().sha256);

    const part = await get('/v1/files/b1', admin, { range: 'bytes=100-199' });
    assert.equal(part.statusCode, 206);
    assert.equal(part.headers['content-range'], 'bytes 100-199/5000');
    assert.ok(part.rawPayload.equals(content.subarray(100, 200)));

    const tail = await get('/v1/files/b1', admin, { range: 'bytes=-10' });
    assert.ok(tail.rawPayload.equals(content.subarray(4990)));
    assert.equal((await get('/v1/files/b1', admin, { range: 'bytes=9999-' })).statusCode, 416);
  });

  test('POST com ?name= (clientes de celular) também funciona', async () => {
    const m = multipart('tmp-123.bin', Buffer.from('abc'));
    const r = await app.inject({ method: 'POST', url: '/v1/files/b5?name=Meu%20Livro.cbz', headers: { ...m.headers, authorization: `Bearer ${admin}` }, payload: m.payload });
    assert.equal(r.statusCode, 201);
    assert.equal(r.json().filename, 'Meu Livro.cbz');
    await app.inject({ method: 'DELETE', url: '/v1/files/b5', headers: { authorization: `Bearer ${admin}` } });
  });

  test('arquivos são privados por usuário', async () => {
    assert.equal((await get('/v1/files/b1', ana)).statusCode, 404);
  });

  test('formato inválido e id malicioso são recusados', async () => {
    const m = multipart('virus.exe', Buffer.from('x'));
    const bad = await app.inject({ method: 'PUT', url: '/v1/files/b2', headers: { ...m.headers, authorization: `Bearer ${admin}` }, payload: m.payload });
    assert.equal(bad.statusCode, 415);
    const evil = await app.inject({ method: 'PUT', url: '/v1/files/..%2F..%2Fx', headers: { ...m.headers, authorization: `Bearer ${admin}` }, payload: m.payload });
    assert.equal(evil.statusCode, 400);
  });

  test('cota de armazenamento é respeitada', async () => {
    config.quotaBytes = 6000;
    const m = multipart('outro.pdf', content);
    const r = await app.inject({ method: 'PUT', url: '/v1/files/b3', headers: { ...m.headers, authorization: `Bearer ${admin}` }, payload: m.payload });
    assert.equal(r.statusCode, 413);
    assert.equal(r.json().error, 'quota');
    assert.equal(fs.readdirSync(path.join(dir, 'files', adminId)).filter((f) => f.endsWith('.tmp')).length, 0);
    config.quotaBytes = 0;
  });

  test('apagar remove do disco', async () => {
    const r = await app.inject({ method: 'DELETE', url: '/v1/files/b1', headers: { authorization: `Bearer ${admin}` } });
    assert.equal(r.statusCode, 200);
    assert.equal((await get('/v1/files/b1', admin)).statusCode, 404);
  });
});

describe('backup', () => {
  test('gera cópia do banco e dos arquivos, e mantém só as últimas N', async () => {
    const m = multipart('b.pdf', Buffer.from('conteudo'));
    await app.inject({ method: 'PUT', url: '/v1/files/bk', headers: { ...m.headers, authorization: `Bearer ${admin}` }, payload: m.payload });

    const first = await runBackup(db, config);
    assert.equal(first.files, 1);
    const copy = path.join(config.backup.dir, first.name, 'lume.db');
    assert.ok(fs.statSync(copy).size > 0);

    // o backup abre e tem os dados
    const { default: Database } = await import('better-sqlite3');
    const b = new Database(copy, { readonly: true });
    assert.equal((b.prepare('SELECT COUNT(*) n FROM users').get() as { n: number }).n >= 3, true);
    b.close();

    await runBackup(db, config);
    await runBackup(db, config);
    assert.equal(fs.readdirSync(config.backup.dir).length, 2); // keep = 2

    const list = (await get('/v1/admin/backups', admin)).json();
    assert.equal(list.backups.length, 2);
  });
});


test('feed exige autorização por tipo, oculta publicações e mantém clientes antigos compatíveis', async () => {
  const prefs = { books: true, reviews: true, goals: true };
  const patchPrefs = (body: object) => app.inject({ method: 'PATCH', url: '/v1/feed/preferences', headers: json(ana), payload: JSON.stringify(body) });
  assert.equal((await post('/v1/feed/posts', { type: 'review', title: 'Livro privado', author: 'Autora', text: 'Minha resenha' }, ana)).statusCode, 403);
  assert.equal((await patchPrefs(prefs)).statusCode, 200);
  await app.inject({ method: 'PATCH', url: '/v1/me', headers: json(ana), payload: JSON.stringify({ share: true }) });
  assert.equal((await post('/v1/feed/posts', { type: 'review', title: 'Livro privado', author: 'Autora', text: 'Minha resenha' }, ana)).statusCode, 201);
  const all = (await get('/v1/feed?types=all', admin)).json().items as { id: number; type: string; payload: { text?: string } }[];
  const review = all.find((item) => item.type === 'review' && item.payload.text === 'Minha resenha');
  assert.ok(review);
  assert.ok(!(await get('/v1/feed', admin)).json().items.some((item: { type: string }) => item.type === 'review'));
  const denied = await app.inject({ method: 'DELETE', url: `/v1/feed/posts/${review.id}`, headers: { authorization: `Bearer ${admin}` } });
  assert.equal(denied.statusCode, 404, denied.body);
  await patchPrefs({ ...prefs, reviews: false });
  assert.ok(!(await get('/v1/feed?types=all', admin)).json().items.some((item: { id: number }) => item.id === review.id));
  assert.ok((await get('/v1/feed?types=all', ana)).json().items.some((item: { id: number }) => item.id === review.id));
  assert.equal((await app.inject({ method: 'DELETE', url: `/v1/feed/posts/${review.id}`, headers: { authorization: `Bearer ${ana}` } })).statusCode, 200);
});

test('tipo do arquivo para o espaço por tipo', () => {
  assert.equal(storageKind('Dom Casmurro.EPUB'), 'books');
  assert.equal(storageKind('livro.pdf'), 'books');
  assert.equal(storageKind('fita.m4b'), 'audiobooks');
  assert.equal(storageKind('faixa', 'audio/mpeg'), 'audiobooks');
  assert.equal(storageKind('gibi.cbr'), 'comics');
  assert.equal(storageKind('sem-extensao', 'application/vnd.comicbook+zip'), 'comics');
  assert.equal(storageKind('foto.png', 'image/png'), 'other');
});

test('espaço do admin traz o total por tipo e o catálogo', async () => {
  const m = multipart('fita.m4b', Buffer.alloc(700, 1));
  const up = await app.inject({ method: 'PUT', url: '/v1/files/fita1', headers: { ...m.headers, authorization: `Bearer ${admin}` }, payload: m.payload });
  assert.equal(up.statusCode, 201);
  const s = (await get('/v1/admin/storage', admin)).json();
  assert.equal(typeof s.library, 'number');
  assert.deepEqual(Object.keys(s.byType).sort(), ['audiobooks', 'books', 'comics', 'other']);
  assert.ok(s.byType.audiobooks.count >= 1 && s.byType.audiobooks.bytes >= 700);
  const sum = Object.values(s.byType as Record<string, { bytes: number }>).reduce((n, k) => n + k.bytes, 0);
  assert.ok(sum > 0 && sum <= s.files + s.library);
});
