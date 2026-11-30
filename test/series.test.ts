import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSeriesVolume, seriesGroups, seriesPosition } from '../src/domain/series';
import type { Book } from '../src/domain/types';

const book = (id: string, title: string, seriesIndex?: number, series: string = 'Órbita'): Book => ({
  id, title, series, seriesIndex, author: '', genre: '', format: 'epub', pages: 0, read: 0, rating: 0,
  description: '', cover: { bg: '', fg: '', shape: 'arch' }, addedAt: 0,
});

test('agrupa por série e ordena por volume mesmo com lacunas, edições repetidas e nomes sem acento', () => {
  const input = [
    book('unnumbered', 'Extra'), book('four', 'Volume IV', 4), book('two-z', 'Zeta', 2),
    book('one', 'Volume I', 1, ' orbita '), book('two-a', 'Alfa', 2), book('none', 'Avulso', undefined, ' '),
  ];
  const [group] = seriesGroups(input);
  assert.equal(group.key, 'orbita');
  assert.deepEqual(group.books.map(({ id }) => id), ['one', 'two-a', 'two-z', 'four', 'unnumbered']);
  assert.equal(seriesPosition(input[2], group)?.next?.id, 'four');
  assert.equal(seriesPosition(input[2], group)?.sequential, false);
  assert.equal(seriesPosition(input[0], group)?.next, undefined);
  assert.equal(seriesPosition(input[5], group), null);
  assert.equal(input[0].id, 'unnumbered');
});

test('sequência completa informa posição, total e próximo volume', () => {
  const input = [book('four', 'IV', 4), book('two', 'II', 2), book('one', 'I', 1), book('three', 'III', 3)];
  const [group] = seriesGroups(input);
  assert.deepEqual(seriesPosition(input[1], group), { volume: 2, total: 4, sequential: true, next: input[3] });
  assert.equal(seriesPosition(input[0], group)?.next, undefined);
  assert.deepEqual(seriesGroups([book('none', 'Avulso', undefined, '')]), []);
});

test('aceita volumes fracionários e valida a edição do número', () => {
  assert.equal(parseSeriesVolume(' 1,5 '), 1.5);
  assert.equal(parseSeriesVolume('2.5'), 2.5);
  assert.equal(parseSeriesVolume('0'), undefined);
  assert.equal(parseSeriesVolume('1..5'), undefined);
  const input = [book('extra', 'Extra', 1.5), book('one', 'Primeiro', 1), book('two', 'Segundo', 2)];
  const [group] = seriesGroups(input);
  assert.equal(seriesPosition(input[1], group)?.next?.id, 'extra');
});
