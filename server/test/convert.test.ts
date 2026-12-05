import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { unzipSync } from 'fflate';
import { buildApp } from '../src/app.js';

const fixture = (name: string) => fs.readFileSync(path.join(import.meta.dirname, 'fixtures', name));

/** Corpo multipart com um arquivo no campo "file", como o app envia. */
function multipart(name: string, data: Buffer) {
  const boundary = '----lume-teste';
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`),
    data,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { body, type: `multipart/form-data; boundary=${boundary}` };
}

describe('conversão de CBR em CBZ', () => {
  let app: FastifyInstance;
  let dir: string;
  let ana = '';
  let bia = '';

  const json = { 'content-type': 'application/json' };
  const register = (username: string, invite?: string) =>
    app.inject({ method: 'POST', url: '/v1/auth/register', headers: json, payload: JSON.stringify({ username, password: 'senha-forte-1', invite }) });
  const send = (token: string, name: string, data: Buffer) => {
    const m = multipart(name, data);
    return app.inject({ method: 'POST', url: '/v1/convert/cbz', headers: { authorization: `Bearer ${token}`, 'content-type': m.type }, payload: m.body });
  };

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-convert-'));
    ({ app } = await buildApp({ dataDir: dir, backup: { enabled: false, hour: 4, keep: 2, dir: path.join(dir, 'b') } }, { logger: false }));
    ana = (await register('ana')).json().token;
    const code = (await app.inject({ method: 'POST', url: '/v1/admin/invites', headers: { ...json, authorization: `Bearer ${ana}` }, payload: '{}' })).json().code;
    bia = (await register('bia', code)).json().token;
  });
  after(async () => {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('envia o CBR, recebe um id e baixa o CBZ com o mesmo conteúdo', async () => {
    const res = await send(ana, 'gibi.cbr', fixture('FolderTest.rar'));
    assert.equal(res.statusCode, 201);
    const { id, files } = res.json();
    assert.equal(files, 2);
    const dl = await app.inject({ method: 'GET', url: `/v1/convert/${id}`, headers: { authorization: `Bearer ${ana}` } });
    assert.equal(dl.statusCode, 200);
    assert.equal(dl.headers['content-type'], 'application/vnd.comicbook+zip');
    const out = unzipSync(new Uint8Array(dl.rawPayload));
    assert.equal(out['Folder1/Folder Space/long.txt'].length, 1049076);
  });

  test('só quem enviou baixa; id desconhecido dá 404; sem login, 401', async () => {
    const { id } = (await send(ana, 'gibi.cbr', fixture('FolderTest.rar'))).json();
    assert.equal((await app.inject({ method: 'GET', url: `/v1/convert/${id}`, headers: { authorization: `Bearer ${bia}` } })).statusCode, 404);
    assert.equal((await app.inject({ method: 'GET', url: '/v1/convert/nao-existe', headers: { authorization: `Bearer ${ana}` } })).statusCode, 404);
    assert.equal((await app.inject({ method: 'GET', url: `/v1/convert/${id}` })).statusCode, 401);
  });

  test('MOBI que não é MOBI volta 422', async () => {
    const m = multipart('livro.mobi', Buffer.from('PK\x03\x04 isto não é mobi'));
    const res = await app.inject({
      method: 'POST',
      url: '/v1/convert/epub',
      headers: { authorization: `Bearer ${ana}`, 'content-type': m.type },
      payload: m.body,
    });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().error, 'not_mobi');
  });

  test('o que não é RAR e RAR com senha voltam com erro claro', async () => {
    const zip = await send(ana, 'falso.cbr', Buffer.from('PK\x03\x04 isto não é rar'));
    assert.equal(zip.statusCode, 422);
    assert.equal(zip.json().error, 'not_rar');
    const locked = await send(ana, 'senha.cbr', fixture('HeaderEnc1234.rar'));
    assert.equal(locked.statusCode, 422);
    assert.equal(locked.json().error, 'encrypted');
  });
});
