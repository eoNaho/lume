import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import type { DB } from '../src/db.js';
import { DIAGNOSTICS_KEEP_DAYS } from '../src/routes/diagnostics.js';

describe('diagnósticos enviados pelo app', () => {
  let app: FastifyInstance;
  let db: DB;
  let dir: string;
  let admin = '';
  let ana = '';

  const auth = (t: string) => ({ authorization: `Bearer ${t}` });
  const json = (t?: string) => ({ ...(t ? { authorization: `Bearer ${t}` } : {}), 'content-type': 'application/json' });
  const post = (url: string, body: unknown, t?: string, ip = '127.0.0.1') =>
    app.inject({ method: 'POST', url, headers: json(t), payload: JSON.stringify(body), remoteAddress: ip });
  const report = { version: '0.1.8', platform: 'android', logs: [{ at: '2026-12-03T10:00:00Z', area: 'widget', message: 'falhou' }] };

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-diag-'));
    ({ app, db } = await buildApp({ dataDir: dir, backup: { enabled: false, hour: 4, keep: 2, dir: path.join(dir, 'b') } }, { logger: false }));
    admin = (await post('/v1/auth/register', { username: 'admin', password: 'senha-forte-1' })).json().token;
    const code = (await post('/v1/admin/invites', {}, admin)).json().code as string;
    ana = (await post('/v1/auth/register', { username: 'ana', password: 'senha-forte-2', invite: code })).json().token;
  });
  after(async () => {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('precisa de login e de um relatório válido', async () => {
    assert.equal((await post('/v1/diagnostics', report)).statusCode, 401);
    assert.equal((await post('/v1/diagnostics', { logs: [] }, ana)).statusCode, 400);
    assert.equal((await post('/v1/diagnostics', { logs: [{ at: 'x', area: 'a', message: 'm'.repeat(5000) }] }, ana)).statusCode, 400);
    assert.equal((await post('/v1/diagnostics', { logs: Array.from({ length: 81 }, () => report.logs[0]) }, ana)).statusCode, 400);
  });

  test('envio aparece para o admin, com o nome de quem mandou, e pode ser apagado', async () => {
    const sent = await post('/v1/diagnostics', report, ana, '10.0.0.2');
    assert.equal(sent.statusCode, 201);
    const list = await app.inject({ method: 'GET', url: '/v1/admin/diagnostics', headers: auth(admin) });
    const reports = list.json().reports as { id: string; username: string; version: string; logs: { area: string }[] }[];
    const mine = reports.find((r) => r.id === sent.json().id);
    assert.equal(mine?.username, 'ana');
    assert.equal(mine?.version, '0.1.8');
    assert.equal(mine?.logs[0].area, 'widget');

    const del = await app.inject({ method: 'DELETE', url: `/v1/admin/diagnostics/${sent.json().id}`, headers: auth(admin) });
    assert.equal(del.statusCode, 200);
    const again = await app.inject({ method: 'DELETE', url: `/v1/admin/diagnostics/${sent.json().id}`, headers: auth(admin) });
    assert.equal(again.statusCode, 404);
  });

  test('só admin lê ou apaga', async () => {
    assert.equal((await app.inject({ method: 'GET', url: '/v1/admin/diagnostics', headers: auth(ana) })).statusCode, 403);
    assert.equal((await app.inject({ method: 'DELETE', url: '/v1/admin/diagnostics/x', headers: auth(ana) })).statusCode, 403);
  });

  test('relatórios antigos são apagados no próximo envio', async () => {
    const old = Date.now() - (DIAGNOSTICS_KEEP_DAYS + 1) * 86_400_000;
    const userId = (db.prepare("SELECT id FROM users WHERE username = 'ana'").get() as { id: string }).id;
    db.prepare("INSERT INTO diagnostics (id, user_id, logs, created_at) VALUES ('velho', ?, '[]', ?)").run(userId, old);
    await post('/v1/diagnostics', report, ana, '10.0.0.3');
    const left = db.prepare("SELECT COUNT(*) AS n FROM diagnostics WHERE id = 'velho'").get() as { n: number };
    assert.equal(left.n, 0);
  });

  test('limita a 5 envios por minuto', async () => {
    let last = 0;
    for (let i = 0; i < 7; i++) last = (await post('/v1/diagnostics', report, ana, '10.0.0.9')).statusCode;
    assert.equal(last, 429);
  });
});
