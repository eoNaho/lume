import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audioProgress, chapterAt, chaptersOf, commonTitle, formatTime, globalSeconds, isAudioExt, locate, naturalCompare, totalDuration, trackTitle } from '../src/domain/audiobook';

const tracks = [
  { title: 'Um', ext: 'mp3', duration: 100 },
  { title: 'Dois', ext: 'mp3', duration: 200 },
  { title: 'Três', ext: 'mp3', duration: 50 },
];

test('duração total só quando todas as faixas são conhecidas', () => {
  assert.equal(totalDuration(tracks), 350);
  assert.equal(totalDuration([...tracks, { title: 'x', ext: 'mp3' }]), undefined);
  assert.equal(totalDuration([]), undefined);
});

test('posição global e o caminho de volta', () => {
  assert.equal(globalSeconds(tracks, 0, 30), 30);
  assert.equal(globalSeconds(tracks, 2, 10), 310);
  assert.deepEqual(locate(tracks, 30), { track: 0, position: 30 });
  assert.deepEqual(locate(tracks, 100), { track: 1, position: 0 });
  assert.deepEqual(locate(tracks, 310), { track: 2, position: 10 });
  assert.deepEqual(locate(tracks, 9999), { track: 2, position: 50 }); // fora do fim, para no fim
  assert.deepEqual(locate(tracks, -5), { track: 0, position: 0 });
  for (const s of [0, 99, 100, 299.5, 349]) {
    const { track, position } = locate(tracks, s);
    assert.equal(globalSeconds(tracks, track, position), s);
  }
});

test('faixa com duração desconhecida segura a posição nela', () => {
  const partial = [{ title: 'a', ext: 'mp3', duration: 100 }, { title: 'b', ext: 'mp3' }, { title: 'c', ext: 'mp3' }];
  assert.deepEqual(locate(partial, 500), { track: 1, position: 400 });
});

test('capítulos: os do arquivo, senão um por faixa', () => {
  const file = [{ title: 'B', start: 60 }, { title: 'A', start: 0 }];
  assert.deepEqual(chaptersOf(tracks, file), [{ title: 'A', start: 0 }, { title: 'B', start: 60 }]);
  assert.deepEqual(chaptersOf(tracks, undefined), [{ title: 'Um', start: 0 }, { title: 'Dois', start: 100 }, { title: 'Três', start: 300 }]);
  assert.deepEqual(chaptersOf([tracks[0]], undefined), []);
  assert.deepEqual(chaptersOf([{ title: 'a', ext: 'mp3' }, { title: 'b', ext: 'mp3' }], undefined), [{ title: 'a', start: 0 }]);
});

test('capítulo atual', () => {
  const ch = [{ title: 'A', start: 0 }, { title: 'B', start: 100 }, { title: 'C', start: 300 }];
  assert.equal(chapterAt(ch, 0), 0);
  assert.equal(chapterAt(ch, 99.9), 1); // a 0,25 s do começo já conta como o próximo (o salto cai um pouco antes)
  assert.equal(chapterAt(ch, 150), 1);
  assert.equal(chapterAt(ch, 9999), 2);
  assert.equal(chapterAt([], 10), -1);
});

test('progresso em minutos para a estante', () => {
  assert.deepEqual(audioProgress(0, 3600), { read: 0, pages: 60 });
  assert.deepEqual(audioProgress(1830, 3600), { read: 30, pages: 60 });
  assert.deepEqual(audioProgress(3600, 3601), { read: 60, pages: 61 });
  assert.deepEqual(audioProgress(9999, 60), { read: 1, pages: 1 });
  assert.deepEqual(audioProgress(125, undefined), { read: 2, pages: 0 });
});

test('tempo, extensões, ordem e títulos das faixas', () => {
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(3725.9), '1:02:05');
  assert.equal(formatTime(-3), '0:00');
  assert.ok(isAudioExt('M4B') && isAudioExt('opus') && !isAudioExt('epub'));
  assert.deepEqual(['10 - x.mp3', '2 - x.mp3', '1 - x.mp3'].sort(naturalCompare), ['1 - x.mp3', '2 - x.mp3', '10 - x.mp3']);
  assert.equal(commonTitle(['Dom Casmurro - 01.mp3', 'Dom Casmurro - 02.mp3', 'Dom Casmurro - 10.mp3']), 'Dom Casmurro');
  assert.equal(commonTitle(['a.mp3', 'b.mp3']), '');
  assert.equal(trackTitle('03 - O Agregado.mp3', 2), 'O Agregado');
  assert.equal(trackTitle('07.mp3', 6), 'Faixa 7');
});
