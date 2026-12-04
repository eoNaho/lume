import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { unzipSync } from 'fflate';
import { loadConfig } from '../src/config.js';
import { chapterTitle, hqnowProvider } from '../src/providers/hqnow.js';
import type { NetDeps } from '../src/providers/net.js';

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP = [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];

const BATMAN_CHAPTERS = Array.from({ length: 35 }, (_, index) => ({
  id: 100 + index,
  number: String(index + 1),
  name: index === 0 ? 'O Truque da Faca' : `Capítulo ${index + 1}`,
  oneshot: false,
})).reverse(); // a API pode devolver fora de ordem; o provider ordena

const SERIES = [
  {
    id: 5,
    name: 'Batman',
    synopsis: 'Uma nova era para o Cavaleiro das Trevas em Gotham.',
    publisherName: 'DC Comics',
    status: 'Concluído',
    hqCover: 'http://static.hq-now.com/hqs/hqs/uploads/picture/image/248620/0001.jpg',
    impressionsCount: 565093,
  },
  {
    id: 855,
    name: 'A História Inédita do Batman',
    synopsis: 'Uma história especial.',
    publisherName: 'DC Comics',
    status: 'Concluído',
    hqCover: 'http://evil.example/cover.jpg',
    impressionsCount: 24340,
  },
];

const CHAPTERS: Record<number, { id: number; number: string; name: string; oneshot: boolean }[]> = {
  5: BATMAN_CHAPTERS,
  855: [{ id: 900, number: '1', name: 'Único', oneshot: true }],
};

const PICTURES: Record<number, { id: number; pictureUrl: string }[]> = {
  100: [
    { id: 3, pictureUrl: 'http://static.hq-now.com/pages/page3.png' },
    { id: 1, pictureUrl: 'http://static.hq-now.com/pages/page1.jpg' },
    { id: 2, pictureUrl: 'http://static.hq-now.com/pages/page2.webp' },
  ],
  101: [{ id: 1, pictureUrl: 'http://static.hq-now.com/pages/bad.jpg' }],
  102: [{ id: 1, pictureUrl: 'http://static.hq-now.com/pages/page1.jpg' }],
};

const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const image = (bytes: number[], mime: string) =>
  new Response(new Uint8Array(bytes), {
    headers: { 'content-type': mime, 'content-length': String(bytes.length) },
  });

describe('HQ Now', () => {
  let dir = '';
  const calls: { url: URL; init?: RequestInit }[] = [];

  const fakeFetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    if (url.hostname === 'admin.hq-now.com') {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        query?: string;
        variables?: Record<string, unknown>;
      };
      const query = body.query ?? '';
      if (query.includes('getHqsByName')) return json({ data: { getHqsByName: SERIES } });
      if (query.includes('getChapterById')) {
        const hqId = Number(body.variables?.hqId);
        const chapterId = Number(body.variables?.chapterId);
        const series = SERIES.find((item) => item.id === hqId);
        const chapter = series ? (CHAPTERS[series.id] ?? []).find((item) => item.id === chapterId) : undefined;
        return json({
          data: {
            hq: series ? [{ ...series, capitulos: CHAPTERS[series.id] ?? [] }] : [],
            chapter: chapter ? { ...chapter, pictures: PICTURES[chapter.id] ?? [] } : null,
          },
        });
      }
      if (query.includes('getHqsById')) {
        const data: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(body.variables ?? {})) {
          const index = key.replace(/^id/, '');
          const series = SERIES.find((item) => item.id === value);
          data[`s${index}`] = series ? [{ ...series, capitulos: CHAPTERS[series.id] ?? [] }] : [];
        }
        return json({ data });
      }
    }
    if (url.hostname === 'static.hq-now.com') {
      if (url.pathname.endsWith('bad.jpg')) return new Response('não é imagem', { status: 200 });
      if (url.pathname.endsWith('.png')) return image(PNG, 'image/png');
      if (url.pathname.endsWith('.webp')) return image(WEBP, 'image/webp');
      return image(JPEG, 'image/jpeg');
    }
    return new Response('not found', { status: 404 });
  };
  const lookup = async () => ['93.184.216.34'];
  const deps: NetDeps = { fetchImpl: fakeFetch, lookup };

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-hqnow-test-'));
  });
  after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
  beforeEach(() => {
    calls.length = 0;
  });

  test('configuração: fonte opcional', () => {
    const cfg = loadConfig({ LUME_PROVIDERS: 'hqnow,invalid' });
    assert.deepEqual(cfg.providers.enabled, ['hqnow']);
  });

  test('título do capítulo: número quando há nome próprio, anual sem "Capítulo"', () => {
    assert.equal(chapterTitle('Batman', { number: '10', name: 'Queda de Confiança' }, 20), 'Batman — Capítulo 10: Queda de Confiança');
    assert.equal(chapterTitle('Batman', { number: '23.1', name: 'Extra' }, 20), 'Batman — Capítulo 23.1: Extra');
    assert.equal(chapterTitle('Batman', { number: '-5', name: 'Anual 1', oneshot: true }, 20), 'Batman — Anual 1');
    assert.equal(chapterTitle('Batman', { number: '3', name: '' }, 20), 'Batman — Capítulo 3');
    assert.equal(chapterTitle('Batman', { number: '4', name: 'Capítulo 4' }, 20), 'Batman — Capítulo 4');
    assert.equal(chapterTitle('Batman', { number: '1', name: 'Único', oneshot: true }, 1), 'Batman');
  });

  test('busca capítulos, ordena por número, pagina e monta o título', async () => {
    const provider = hqnowProvider(deps);
    const first = await provider.search('batman', 1);

    assert.equal(first.items.length, 30);
    assert.equal(first.hasMore, true);
    assert.equal(first.items[0].ref, '5:100');
    assert.equal(first.items[0].title, 'Batman — Capítulo 1: O Truque da Faca');
    assert.equal(first.items[0].author, 'DC Comics');
    assert.equal(first.items[0].language, 'pt');
    assert.equal(first.items[0].genre, 'DC Comics');
    assert.equal(first.items[0].files[0].format, 'cbz');
    assert.equal(first.items[0].cover, 'https://static.hq-now.com/hqs/hqs/uploads/picture/image/248620/0001.jpg');
    assert.match(first.items[0].description ?? '', /Gotham/);
    assert.equal(first.items[29].title, 'Batman — Capítulo 30');

    const second = await provider.search('batman', 2);
    assert.equal(second.items.length, 6);
    assert.equal(second.hasMore, false);
    assert.equal(second.items[0].title, 'Batman — Capítulo 31');
    assert.equal(second.items[4].title, 'Batman — Capítulo 35');
    assert.equal(second.items[5].ref, '855:900');
    assert.equal(second.items[5].title, 'A História Inédita do Batman');
    // Capa de host que não é da fonte é descartada.
    assert.equal(second.items[5].cover, undefined);

    const seriesCalls = calls.filter((call) => String(call.init?.body).includes('getHqsByName'));
    assert.equal(seriesCalls.length, 1);
  });

  test('filtros de idioma/formato que a fonte não tem devolvem vazio sem chamar a API', async () => {
    const provider = hqnowProvider(deps);
    assert.deepEqual((await provider.search('batman', 1, { language: 'en' })).items, []);
    assert.deepEqual((await provider.search('batman', 1, { format: 'pdf' })).items, []);
    assert.equal(calls.length, 0);
    assert.equal((await provider.search('batman', 1, { language: 'pt', format: 'cbz' })).items.length, 30);
  });

  test('busca vazia não chama a fonte', async () => {
    const provider = hqnowProvider(deps);
    assert.deepEqual(await provider.search('   ', 1), { items: [], hasMore: false });
    assert.equal(calls.length, 0);
  });

  test('resolve completa os dados do capítulo', async () => {
    const provider = hqnowProvider(deps);
    const book = await provider.resolve('5:100');
    assert.equal(book.title, 'Batman — Capítulo 1: O Truque da Faca');
    assert.equal(book.author, 'DC Comics');
    assert.equal(book.cover, 'https://static.hq-now.com/hqs/hqs/uploads/picture/image/248620/0001.jpg');
    assert.match(book.description ?? '', /Gotham/);
  });

  test('baixa as páginas em ordem e monta um CBZ válido', async () => {
    const provider = hqnowProvider(deps);
    assert.ok(provider.download);
    const destination = path.join(dir, 'capitulo.tmp');
    const result = await provider.download('5:100', 'cbz', destination, 10 * 1024 * 1024);

    const bytes = fs.readFileSync(destination);
    assert.equal(result.format, 'cbz');
    assert.equal(result.size, bytes.length);
    assert.equal(result.sha256, createHash('sha256').update(bytes).digest('hex'));

    const files = unzipSync(new Uint8Array(bytes));
    assert.deepEqual(Object.keys(files), ['001.jpg', '002.webp', '003.png']);
    assert.deepEqual([...files['001.jpg']], JPEG);
    assert.deepEqual([...files['002.webp']], WEBP);
    assert.deepEqual([...files['003.png']], PNG);

    const imageCalls = calls.filter((call) => call.url.hostname === 'static.hq-now.com');
    assert.deepEqual(
      imageCalls.map((call) => call.url.pathname.split('/').pop()),
      ['page1.jpg', 'page2.webp', 'page3.png'],
    );
    assert.equal(imageCalls.every((call) => call.url.protocol === 'https:'), true);
  });

  test('recusa página que não é imagem', async () => {
    const provider = hqnowProvider(deps);
    assert.ok(provider.download);
    await assert.rejects(
      provider.download('5:101', 'cbz', path.join(dir, 'invalido.tmp'), 10 * 1024 * 1024),
      /imagem válida/,
    );
  });

  test('recusa capítulo maior que o limite do servidor', async () => {
    const provider = hqnowProvider(deps);
    assert.ok(provider.download);
    await assert.rejects(
      provider.download('5:102', 'cbz', path.join(dir, 'grande.tmp'), 4),
      /limite de importação/,
    );
  });

  test('recusa referência inválida e formato diferente de CBZ', async () => {
    const provider = hqnowProvider(deps);
    await assert.rejects(provider.resolve('abc'), /inválido/);
    await assert.rejects(provider.resolve('1:2:3'), /inválido/);
    assert.ok(provider.download);
    await assert.rejects(
      provider.download('5:100', 'epub', path.join(dir, 'formato.tmp'), 10 * 1024 * 1024),
      /só oferece capítulos em CBZ/,
    );
  });

  test('erro do GraphQL vira uma mensagem da fonte', async () => {
    const provider = hqnowProvider({
      fetchImpl: async () => json({ errors: [{ message: 'consulta inválida' }] }),
      lookup,
    });
    await assert.rejects(provider.search('batman', 1), /recusou o pedido: consulta inválida/);
  });
});
