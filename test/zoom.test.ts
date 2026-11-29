import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_SCALE, clampPan, distance, maxPan, pinchScale } from '../src/ui/zoomMath';

test('zoom: escala acompanha o afastamento dos dedos e respeita os limites', () => {
  assert.equal(pinchScale(1, 100, 200), 2);
  assert.equal(pinchScale(2, 100, 100), 2);
  assert.equal(pinchScale(1, 100, 50), 1); // não diminui abaixo de 1
  assert.equal(pinchScale(3, 100, 900), MAX_SCALE);
  assert.equal(pinchScale(2, 0, 50), 2); // distância inicial inválida não quebra
});

test('zoom: arrastar fica dentro da imagem ampliada', () => {
  assert.equal(maxPan(400, 1), 0); // sem zoom não arrasta
  assert.equal(maxPan(400, 2), 200);
  assert.equal(clampPan(500, 400, 2), 200);
  assert.equal(clampPan(-500, 400, 2), -200);
  assert.equal(clampPan(50, 400, 2), 50);
  assert.equal(clampPan(80, 400, 1), 0);
});

test('zoom: distância entre dois toques', () => {
  assert.equal(distance({ pageX: 0, pageY: 0 }, { pageX: 3, pageY: 4 }), 5);
});
