import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WorkQueue } from '../src/modules/server-library/queue';
import { CURVE_INSET, edgePad, SCREEN_PADDING } from '../src/ui/layout';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('dois trabalhos correm juntos e o terceiro espera', async () => {
  const queue = new WorkQueue(2);
  const running: string[] = [];
  let releaseA!: () => void;
  let releaseB!: () => void;
  queue.enqueue('a', () => {
    running.push('a');
    return new Promise<void>((resolve) => { releaseA = resolve; });
  });
  queue.enqueue('b', () => {
    running.push('b');
    return new Promise<void>((resolve) => { releaseB = resolve; });
  });
  let startedC = false;
  queue.enqueue('c', async () => { startedC = true; });
  await tick();
  assert.deepEqual(running, ['a', 'b']);
  assert.equal(startedC, false);
  assert.equal(queue.enqueue('a', async () => undefined), false);
  releaseA();
  await tick();
  assert.equal(startedC, true);
  releaseB();
});

test('cancelar tira da fila e aborta o que já começou', async () => {
  const queue = new WorkQueue(1);
  let hold!: () => void;
  queue.enqueue('first', () => new Promise<void>((resolve) => { hold = resolve; }));
  let startedQueued = false;
  queue.enqueue('queued', async () => { startedQueued = true; });
  assert.equal(queue.cancel('queued'), true);
  let sawAbort = false;
  queue.enqueue('run', async (signal) => {
    await new Promise<void>((resolve) => {
      signal.addEventListener('abort', () => { sawAbort = true; resolve(); });
    });
  });
  await tick();
  hold();
  await tick();
  assert.equal(queue.cancel('run'), true);
  await tick();
  assert.equal(startedQueued, false);
  assert.equal(sawAbort, true);
});

test('borda curva: inseto zero ainda deixa recuo além do padding da tela', () => {
  assert.equal(edgePad(0), CURVE_INSET + SCREEN_PADDING);
  assert.ok(edgePad(0) > 28);
  assert.equal(edgePad(40), 40 + SCREEN_PADDING);
});
