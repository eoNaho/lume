import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReleaser } from '../src/ui/releaser';

function rig(perFrame = 3) {
  const timers: (() => void)[] = [];
  const frames: (() => void)[] = [];
  const r = createReleaser({ delayMs: 350, perFrame, setTimer: (fn) => timers.push(fn), nextFrame: (fn) => frames.push(fn) });
  const runTimer = () => timers.shift()?.();
  const runFrame = () => frames.shift()?.();
  return { r, runTimer, runFrame, frames };
}

test('releaser: nada roda antes do atraso e depois sai `perFrame` por quadro', () => {
  const { r, runTimer, runFrame } = rig(3);
  const done: number[] = [];
  for (let i = 0; i < 7; i++) r.enqueue(() => done.push(i));
  assert.deepEqual(done, []); // ainda esperando o atraso
  runTimer();
  runFrame();
  assert.deepEqual(done, [0, 1, 2]);
  runFrame();
  assert.deepEqual(done, [0, 1, 2, 3, 4, 5]);
  runFrame();
  assert.equal(done.length, 7);
  assert.equal(r.pending, 0);
});

test('releaser: cancelar tira da fila e uma nova rodada reagenda', () => {
  const { r, runTimer, runFrame } = rig(3);
  const done: string[] = [];
  const cancel = r.enqueue(() => done.push('a'));
  r.enqueue(() => done.push('b'));
  cancel();
  runTimer();
  runFrame();
  assert.deepEqual(done, ['b']);
  r.enqueue(() => done.push('c')); // fila esvaziou: nova rodada com novo atraso
  runTimer();
  runFrame();
  assert.deepEqual(done, ['b', 'c']);
});
