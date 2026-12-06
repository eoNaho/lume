import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';

let app: FastifyInstance;
let service: http.Server;
let dir: string;
let token: string;
let received = '';
let broken = false;

before(async () => {
  service = http.createServer((req, res) => {
    assert.equal(req.url, '/');
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      received = JSON.parse(body).text;
      if (broken) { res.writeHead(200); res.end('não é áudio'); return; }
      const wav = Buffer.alloc(44);
      wav.write('RIFF', 0); wav.write('WAVE', 8);
      res.writeHead(200, { 'content-type': 'audio/wav' }); res.end(wav);
    });
  });
  await new Promise<void>((resolve) => service.listen(0, '127.0.0.1', resolve));
  const address = service.address();
  if (!address || typeof address === 'string') throw new Error('Sem porta');
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-speech-'));
  ({ app } = await buildApp({ dataDir: dir, ttsUrl: `http://127.0.0.1:${address.port}`, backup: { enabled: false, hour: 4, keep: 2, dir } }, { logger: false }));
  const registration = await app.inject({ method: 'POST', url: '/v1/auth/register', payload: { username: 'leitor', password: 'senha-forte-1' } });
  token = registration.json().token;
});
after(async () => {
  await app.close();
  await new Promise<void>((resolve, reject) => service.close((e) => e ? reject(e) : resolve()));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('voz exige sessão e limita o tamanho do trecho', async () => {
  assert.equal((await app.inject({ method: 'POST', url: '/v1/speech', payload: { text: 'Olá' } })).statusCode, 401);
  const headers = { authorization: `Bearer ${token}` };
  assert.equal((await app.inject({ method: 'POST', url: '/v1/speech', headers, payload: { text: 'a'.repeat(701) } })).statusCode, 400);
  assert.equal((await app.inject({ method: 'POST', url: '/v1/speech', headers, payload: { text: ' ' } })).statusCode, 400);
});

test('voz encaminha texto ao Piper e devolve somente o áudio gerado', async () => {
  const headers = { authorization: `Bearer ${token}` };
  assert.equal((await app.inject({ method: 'GET', url: '/v1/speech', headers })).json().available, true);
  const res = await app.inject({ method: 'POST', url: '/v1/speech', headers, payload: { text: 'Olá, mundo.' } });
  assert.equal(res.statusCode, 200);
  assert.equal(received, 'Olá, mundo.');
  assert.equal(Buffer.from(res.json().audio, 'base64').toString('ascii', 0, 4), 'RIFF');
});

test('resposta inválida do motor não é entregue como áudio', async () => {
  broken = true;
  const res = await app.inject({ method: 'POST', url: '/v1/speech', headers: { authorization: `Bearer ${token}` }, payload: { text: 'Teste' } });
  assert.equal(res.statusCode, 503);
  assert.equal(res.json().error, 'unavailable');
  broken = false;
});
