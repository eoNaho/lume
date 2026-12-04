import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAudioMeta } from '../src/data/books/audioMeta';

// ---- montagem de arquivos de teste (MP4 e ID3) ----
const be32 = (n: number) => Uint8Array.of((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const be64 = (n: number) => Uint8Array.of(...be32(Math.floor(n / 2 ** 32)), ...be32(n >>> 0));
const ascii = (s: string) => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 255);
const utf8 = (s: string) => new TextEncoder().encode(s);
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};
const box = (type: string, ...body: Uint8Array[]) => {
  const content = cat(...body);
  return cat(be32(8 + content.length), ascii(type), content);
};
const src = (b: Uint8Array) => ({ size: b.length, read: async (o: number, n: number) => b.subarray(o, o + n) });

const JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 1, 2, 3);
const item = (key: string, type: number, payload: Uint8Array) => box(key, box('data', be32(type), be32(0), payload));

const chplEntry = (seconds: number, title: string) => [
  be64(seconds * 10_000_000),
  Uint8Array.of(utf8(title).length),
  utf8(title),
];

function m4b() {
  const mvhd = box('mvhd', Uint8Array.of(0, 0, 0, 0), be32(0), be32(0), be32(1000), be32(3_725_500)); // 3725,5 s
  const chpl = box(
    'chpl',
    Uint8Array.of(1, 0, 0, 0),
    be32(0),
    Uint8Array.of(2),
    ...chplEntry(0, 'Abertura'),
    ...chplEntry(600, 'Capítulo'),
  );
  const ilst = box(
    'ilst',
    item('©nam', 1, utf8('Dom Casmurro')),
    item('©ART', 1, utf8('Machado de Assis')),
    item('©alb', 1, utf8('Clássicos')),
    item('covr', 13, JPEG),
  );
  const meta = box('meta', Uint8Array.of(0, 0, 0, 0), ilst);
  const moov = box('moov', mvhd, box('udta', chpl, meta));
  // mdat antes do moov, como acontece em arquivos sem "faststart"
  return cat(box('ftyp', ascii('M4B '), be32(0)), box('mdat', new Uint8Array(5000)), moov);
}

const syncsafe = (n: number) => Uint8Array.of((n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127);
const frame3 = (id: string, data: Uint8Array) => cat(ascii(id), be32(data.length), Uint8Array.of(0, 0), data);
const text3 = (id: string, s: string, enc = 3) =>
  frame3(
    id,
    cat(
      Uint8Array.of(enc),
      enc === 1
        ? cat(
            Uint8Array.of(0xff, 0xfe),
            Uint8Array.from([...s].flatMap((ch) => [ch.charCodeAt(0) & 255, ch.charCodeAt(0) >> 8])),
          )
        : utf8(s),
    ),
  );
const chap3 = (id: string, startMs: number, title: string) =>
  frame3(
    'CHAP',
    cat(
      ascii(id),
      Uint8Array.of(0),
      be32(startMs),
      be32(startMs + 1000),
      be32(0xffffffff),
      be32(0xffffffff),
      text3('TIT2', title),
    ),
  );

function mp3() {
  const body = cat(
    text3('TIT2', 'Memórias Póstumas', 1),
    text3('TPE1', 'Machado de Assis'),
    text3('TALB', 'Audiolivros'),
    frame3(
      'APIC',
      cat(Uint8Array.of(0), ascii('image/jpeg'), Uint8Array.of(0, 3), ascii('capa'), Uint8Array.of(0), JPEG),
    ),
    chap3('ch2', 90_000, 'Segundo'),
    chap3('ch1', 0, 'Primeiro'),
    new Uint8Array(20), // padding
  );
  return cat(ascii('ID3'), Uint8Array.of(3, 0, 0), syncsafe(body.length), body, Uint8Array.of(0xff, 0xfb, 0x90, 0));
}

test('M4B: duração, título, autor, álbum, capa e capítulos (moov depois do áudio)', async () => {
  const m = await readAudioMeta(src(m4b()), 'm4b');
  assert.equal(m.duration, 3725.5);
  assert.equal(m.title, 'Dom Casmurro');
  assert.equal(m.author, 'Machado de Assis');
  assert.equal(m.album, 'Clássicos');
  assert.equal(m.cover?.mime, 'image/jpeg');
  assert.deepEqual([...m.cover!.bytes], [...JPEG]);
  assert.deepEqual(m.chapters, [
    { title: 'Abertura', start: 0 },
    { title: 'Capítulo', start: 600 },
  ]);
});

test('MP3 com ID3v2.3: título em UTF-16, autor, capa e capítulos em ordem', async () => {
  const m = await readAudioMeta(src(mp3()), 'mp3');
  assert.equal(m.title, 'Memórias Póstumas');
  assert.equal(m.author, 'Machado de Assis');
  assert.equal(m.album, 'Audiolivros');
  assert.deepEqual([...m.cover!.bytes], [...JPEG]);
  assert.deepEqual(m.chapters, [
    { title: 'Primeiro', start: 0 },
    { title: 'Segundo', start: 90 },
  ]);
  assert.equal(m.duration, undefined);
});

test('arquivo sem tags ou quebrado não lança', async () => {
  assert.deepEqual(await readAudioMeta(src(new Uint8Array(100)), 'mp3'), { chapters: [] });
  assert.deepEqual(await readAudioMeta(src(Uint8Array.of(...ascii('ID3'), 3, 0, 0, 0x7f, 0x7f, 0x7f, 0x7f)), 'mp3'), {
    chapters: [],
  });
  const truncated = m4b().subarray(0, 5100);
  const m = await readAudioMeta(src(truncated), 'm4b');
  assert.deepEqual(m.chapters, []);
});

/** M4B com capítulos só no formato QuickTime: trilha de áudio → tref/chap → trilha de texto (como o iTunes e o Libation gravam). */
function qtM4b() {
  const titles = ['Abertura', 'O "Dom"', 'Capítulo três'];
  const samples = titles.map((t) =>
    cat(Uint8Array.of(utf8(t).length >> 8, utf8(t).length & 255), utf8(t), box('encd', be32(256))),
  );
  const mdat = box('mdat', ...samples); // começa no 0: as amostras ficam a partir do byte 8
  const offsets: number[] = [];
  let at = 8;
  for (const s of samples) {
    offsets.push(at);
    at += s.length;
  }
  const v0 = Uint8Array.of(0, 0, 0, 0);
  const tkhd = (id: number) => box('tkhd', v0, be32(0), be32(0), be32(id), be32(0), be32(0));
  const audio = box('trak', tkhd(1), box('tref', box('chap', be32(2))));
  const stbl = box(
    'stbl',
    box('stts', v0, be32(3), be32(1), be32(45_000), be32(1), be32(30_500), be32(1), be32(14_500)), // 0 s, 45 s, 75,5 s
    box('stsz', v0, be32(0), be32(3), ...samples.map((s) => be32(s.length))),
    box('stsc', v0, be32(2), be32(1), be32(2), be32(1), be32(2), be32(1), be32(1)), // pedaço 1: 2 amostras; depois, 1
    box('stco', v0, be32(2), be32(offsets[0]), be32(offsets[2])),
  );
  const text = box(
    'trak',
    tkhd(2),
    box('mdia', box('mdhd', v0, be32(0), be32(0), be32(1000), be32(90_000)), box('minf', stbl)),
  );
  const mvhd = box('mvhd', v0, be32(0), be32(0), be32(1000), be32(90_000));
  return cat(mdat, box('moov', mvhd, audio, text));
}

test('M4B: capítulos QuickTime (trilha de texto) com stsc em faixas', async () => {
  const m = await readAudioMeta(src(qtM4b()), 'm4b');
  assert.deepEqual(m.chapters, [
    { title: 'Abertura', start: 0 },
    { title: 'O "Dom"', start: 45 },
    { title: 'Capítulo três', start: 75.5 },
  ]);
  assert.equal(m.duration, 90);
});

test('M4B: com chpl e QuickTime, fica o que tem mais capítulos', async () => {
  const m = await readAudioMeta(src(m4b()), 'm4b');
  assert.equal(m.chapters.length, 2);
});

test('M4B: narrador, série, ano, idioma, sinopse e gênero (Audible/AAXClean e tags livres)', async () => {
  const free = (name: string, value: string) =>
    box(
      '----',
      box('mean', be32(0), ascii('com.apple.iTunes')),
      box('name', be32(0), ascii(name)),
      box('data', be32(1), be32(0), utf8(value)),
    );
  const ilst = box(
    'ilst',
    item('©nam', 1, utf8('O Alienista')),
    item('©ART', 1, utf8('Machado de Assis')),
    item('©wrt', 1, utf8('Compositor Qualquer')),
    item('©nrt', 1, utf8('Ana Lima')),
    item('©day', 1, utf8('2019-05-02T00:00:00Z')),
    item('desc', 1, utf8('<p>Um médico <b>funda</b> a Casa Verde.</p>')),
    item('©gen', 1, utf8('Clássicos')),
    free('SERIES', 'Contos Fluminenses'),
    free('SERIES-PART', '2,5'),
    free('LANGUAGE', 'por'),
  );
  const file = cat(box('ftyp', ascii('M4B '), be32(0)), box('moov', box('udta', box('meta', be32(0), ilst))));
  const m = await readAudioMeta(src(file), 'm4b');
  assert.equal(m.author, 'Machado de Assis');
  assert.equal(m.narrator, 'Ana Lima'); // ©nrt vence o compositor
  assert.equal(m.series, 'Contos Fluminenses');
  assert.equal(m.seriesIndex, 2.5);
  assert.equal(m.year, 2019);
  assert.equal(m.language, 'por');
  assert.equal(m.description, 'Um médico funda a Casa Verde.');
  assert.equal(m.genre, 'Clássicos');
});

test('M4B: compositor vira narrador; série pelo movimento do iTunes (©mvn/©mvi)', async () => {
  const ilst = box(
    'ilst',
    item('©ART', 1, utf8('Autora')),
    item('©wrt', 1, utf8('Narrador do Compositor')),
    item('©mvn', 1, utf8('Saga')),
    item('©mvi', 21, Uint8Array.of(0, 3)),
  );
  const file = cat(box('ftyp', ascii('M4A '), be32(0)), box('moov', box('udta', box('meta', be32(0), ilst))));
  const m = await readAudioMeta(src(file), 'm4b');
  assert.equal(m.narrator, 'Narrador do Compositor');
  assert.deepEqual([m.series, m.seriesIndex], ['Saga', 3]);
});

test('MP3: narrador (TXXX), série, ano, idioma, comentário e gênero', async () => {
  const txxx = (key: string, value: string) =>
    frame3('TXXX', cat(Uint8Array.of(3), utf8(key), Uint8Array.of(0), utf8(value)));
  const body = cat(
    text3('TALB', 'Quincas Borba'),
    text3('TCOM', 'Compositor'),
    txxx('NARRATOR', 'Bia Souza'),
    txxx('SERIES', 'Trilogia'),
    txxx('SERIES-PART', 'Livro 2'),
    text3('TYER', '1891'),
    text3('TLAN', 'por'),
    text3('TCON', '(101)Audiolivro'),
    frame3('COMM', cat(Uint8Array.of(3), ascii('por'), Uint8Array.of(0), utf8('Rubião herda tudo.'))),
  );
  const file = cat(ascii('ID3'), Uint8Array.of(3, 0, 0), syncsafe(body.length), body);
  const m = await readAudioMeta(src(file), 'mp3');
  assert.equal(m.narrator, 'Bia Souza');
  assert.deepEqual([m.series, m.seriesIndex], ['Trilogia', 2]);
  assert.equal(m.year, 1891);
  assert.equal(m.language, 'por');
  assert.equal(m.description, 'Rubião herda tudo.');
  assert.equal(m.genre, 'Audiolivro');
});
