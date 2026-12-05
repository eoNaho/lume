import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import { mangadexProvider, unitsOf } from '../src/providers/mangadex.js';
import type { NetDeps } from '../src/providers/net.js';

const mangaId = '11111111-1111-1111-1111-111111111111';
const chapterId = '22222222-2222-2222-2222-222222222222';
const manga = { id: mangaId, attributes: { title: { en: 'A story' }, description: { en: 'Description' }, availableTranslatedLanguages: ['pt-br'], originalLanguage: 'ja' }, relationships: [{ type: 'author', id: mangaId, attributes: { name: 'Author' } }, { type: 'cover_art', id: mangaId, attributes: { fileName: 'cover.jpg' } }] };
const chapter = { id: chapterId, attributes: { title: 'Beginning', chapter: '1', pages: 1, translatedLanguage: 'pt-br' }, relationships: [{ type: 'manga', id: mangaId }, { type: 'scanlation_group', id: mangaId, attributes: { name: 'Grupo' } }] };
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const json = (body: unknown) => new Response(JSON.stringify(body));
const calls: string[] = [];
const deps: NetDeps = { lookup: async () => ['8.8.8.8'], fetchImpl: async (url) => {
  const u = new URL(String(url)); calls.push(u.toString());
  if (u.hostname === 'cdn.mangadex.network') return new Response(png);
  if (u.pathname === '/manga') return json({ data: [manga] });
  if (u.pathname === `/manga/${mangaId}/aggregate`) return json({ volumes: { '1': { volume: '1', chapters: { '1': { id: chapterId, chapter: '1' } } } } });
  if (u.pathname === '/chapter') return json({ data: [chapter] });
  if (u.pathname === '/cover') return json({ data: [] });
  if (u.pathname === `/manga/${mangaId}`) return json({ data: manga });
  if (u.pathname === `/chapter/${chapterId}`) return json({ data: chapter });
  if (u.pathname === `/at-home/server/${chapterId}`) return json({ baseUrl: 'https://cdn.mangadex.network', chapter: { hash: 'abcdef', data: ['1.png'] } });
  return new Response('', { status: 404 });
} };

test('MangaDex busca capítulos por idioma, preserva créditos e importa CBZ', async () => {
  calls.length = 0;
  const provider = mangadexProvider(deps, async () => {});
  const result = await provider.search('A story', 1, { language: 'pt' });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].ref, `${mangaId}|pt-br|v:1`);
  assert.equal(result.items[0].author, 'Author');
  assert.ok(calls.some((url) => url.includes('translatedLanguage[]=pt-br') || url.includes('translatedLanguage%5B%5D=pt-br')));
  assert.ok(calls.some((url) => url.includes('/manga?') && url.includes('contentRating[]=erotica') && url.includes('availableTranslatedLanguage[]=pt-br') && url.includes('availableTranslatedLanguage[]=pt')));
  assert.deepEqual(await provider.search('A story', 1, { format: 'pdf' }), { items: [], hasMore: false });
  assert.equal((await provider.resolve(result.items[0].ref)).title, result.items[0].title);
  const dir = await mkdtemp(join(tmpdir(), 'lume-mangadex-'));
  try {
    const dest = join(dir, 'book.cbz');
    const info = await provider.download!(result.items[0].ref, 'cbz', dest, 10000);
    const zip = await readFile(dest);
    assert.equal(info.size, zip.length);
    assert.deepEqual(unzipSync(zip)['001-001.png'], png);
    assert.match(new TextDecoder().decode(unzipSync(zip)['ComicInfo.xml']), /MangaDex/);
    assert.match(new TextDecoder().decode(unzipSync(zip)['ComicInfo.xml']), /Grupo/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('MangaDex recusa referência inválida e servidor de imagens privado', async () => {
  const provider = mangadexProvider({ ...deps, fetchImpl: async (url, init) => {
    if (new URL(String(url)).pathname.startsWith('/at-home/')) return json({ baseUrl: 'https://127.0.0.1', chapter: { hash: 'abcd', data: ['1.png'] } });
    return deps.fetchImpl!(url, init);
  } }, async () => {});
  await assert.rejects(provider.resolve('bad'));
  await assert.rejects(provider.download!(`${mangaId}|pt-br|v:1`, 'cbz', 'unused', 1000), /host|intern|permitid/i);
});

test('MangaDex recusa volume quando nenhum capítulo tem páginas', async () => {
  const provider = mangadexProvider({ ...deps, fetchImpl: async (url, init) => {
    if (new URL(String(url)).pathname === '/chapter') return json({ data: [] });
    return deps.fetchImpl!(url, init);
  } }, async () => {});
  await assert.rejects(provider.download!(`${mangaId}|pt-br|v:1`, 'cbz', 'unused', 1000), /não há páginas/i);
});

test('MangaDex numera blocos sem volume pelo primeiro capítulo', () => {
  const units = unitsOf({
    none: {
      volume: 'none',
      chapters: {
        '7': { chapter: '7', id: '33333333-3333-3333-3333-333333333333' },
        '8': { chapter: '8', id: '44444444-4444-4444-4444-444444444444' },
        '9': { chapter: '9', id: '55555555-5555-5555-5555-555555555555' },
      },
    },
  });
  assert.equal(units.length, 1);
  assert.equal(units[0].key, 'n:0');
  assert.equal(units[0].index, 1);
  assert.equal(units[0].number, 7);
});

test('MangaDex entrega o volume mesmo com capítulo externo, avisando no ComicInfo', async () => {
  const externalId = '33333333-3333-3333-3333-333333333333';
  const availableId = '44444444-4444-4444-4444-444444444444';
  const chapterXml = (id: string, chapter: string, extra: object) => ({
    id,
    attributes: { chapter, translatedLanguage: 'pt-br', ...extra },
    relationships: [{ type: 'manga', id: mangaId }],
  });
  const partialDeps: NetDeps = {
    lookup: async () => ['8.8.8.8'],
    fetchImpl: async (url, init) => {
      const u = new URL(String(url));
      if (u.hostname === 'cdn.mangadex.network') return new Response(png);
      if (u.pathname === `/manga/${mangaId}/aggregate`) {
        return json({ volumes: { '1': { volume: '1', chapters: { '1': { id: externalId, chapter: '1' }, '2': { id: availableId, chapter: '2' } } } } });
      }
      if (u.pathname === '/chapter') {
        return json({ data: [chapterXml(externalId, '1', { pages: 0, externalUrl: 'https://editora.example/1' }), chapterXml(availableId, '2', { pages: 1 })] });
      }
      if (u.pathname === `/manga/${mangaId}`) return json({ data: manga });
      if (u.pathname === `/at-home/server/${availableId}`) return json({ baseUrl: 'https://cdn.mangadex.network', chapter: { hash: 'abcdef', data: ['1.png'] } });
      return new Response('', { status: 404 });
    },
  };
  const provider = mangadexProvider(partialDeps, async () => {});
  const dir = await mkdtemp(join(tmpdir(), 'lume-mangadex-parcial-'));
  try {
    const dest = join(dir, 'book.cbz');
    await provider.download!(`${mangaId}|pt-br|v:1`, 'cbz', dest, 10000);
    const zip = unzipSync(await readFile(dest));
    assert.deepEqual(zip['001-001.png'], png);
    const xml = new TextDecoder().decode(zip['ComicInfo.xml']);
    assert.match(xml, /\(parcial\)/);
    assert.match(xml, /fora deste arquivo.*1/i);
    assert.match(xml, /<PageCount>1<\/PageCount>/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('MangaDex grava Number do bloco sem volume no ComicInfo', async () => {
  const first = '55555555-5555-5555-5555-555555555555';
  const second = '66666666-6666-6666-6666-666666666666';
  const looseDeps: NetDeps = {
    lookup: async () => ['8.8.8.8'],
    fetchImpl: async (url, init) => {
      const u = new URL(String(url));
      const p = u.pathname;
      if (u.hostname === 'cdn.mangadex.network') return new Response(png);
      if (p === `/manga/${mangaId}/aggregate`) {
        return json({ volumes: { none: { volume: 'none', chapters: { '5': { id: first, chapter: '5' }, '6': { id: second, chapter: '6' } } } } });
      }
      if (p === '/chapter') {
        return json({ data: [
          { id: first, attributes: { chapter: '5', pages: 1, translatedLanguage: 'pt-br' }, relationships: [{ type: 'manga', id: mangaId }] },
          { id: second, attributes: { chapter: '6', pages: 1, translatedLanguage: 'pt-br' }, relationships: [{ type: 'manga', id: mangaId }] },
        ] });
      }
      if (p === `/manga/${mangaId}`) return json({ data: manga });
      if (p === `/at-home/server/${first}` || p === `/at-home/server/${second}`) {
        return json({ baseUrl: 'https://cdn.mangadex.network', chapter: { hash: 'abcdef', data: ['1.png'] } });
      }
      return new Response('', { status: 404 });
    },
  };
  const provider = mangadexProvider(looseDeps, async () => {});
  const dir = await mkdtemp(join(tmpdir(), 'lume-mangadex-bloco-'));
  try {
    const dest = join(dir, 'book.cbz');
    await provider.download!(`${mangaId}|pt-br|n:0`, 'cbz', dest, 10000);
    const zip = unzipSync(await readFile(dest));
    const xml = new TextDecoder().decode(zip['ComicInfo.xml']);
    assert.match(xml, /<Number>5<\/Number>/);
    assert.doesNotMatch(xml, /<Volume>/);
    assert.deepEqual(zip['001-001.png'], png);
    assert.deepEqual(zip['002-001.png'], png);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
