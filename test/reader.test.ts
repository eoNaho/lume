import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSnippets, fold, htmlToText } from '../src/data/books/search';
import { IDLE_MS, formatClock, isPaused, newClock, ping, tick } from '../src/modules/reader/clock';

test('busca: htmlToText tira script, estilo e marcação e decodifica entidades', () => {
  const t = htmlToText('<html><head><style>p{}</style></head><body><h1>Caf&#233;</h1><p>Olá &amp; <b>adeus</b></p><script>x=1</script></body></html>');
  assert.equal(t, 'Café Olá & adeus');
});

test('busca: ignora acento e maiúscula e mantém o contexto', () => {
  assert.equal(fold('Ação').length, 'Ação'.length);
  const hits = findSnippets('Era uma vez uma AÇÃO heroica no fim da tarde.', 'acao', 3, 10);
  assert.equal(hits.length, 1);
  assert.match(hits[0], /AÇÃO/);
  assert.deepEqual(findSnippets('texto qualquer', 'a'), []); // consulta curta demais
  assert.equal(findSnippets('aa aa aa aa', 'aa', 2).length, 2); // respeita o máximo
});

test('relógio: conta enquanto há atividade e pausa depois de IDLE_MS', () => {
  let c = newClock(0);
  c = tick(c, 30_000);
  assert.equal(c.activeMs, 30_000);
  c = ping(c, 30_000);
  c = tick(c, 30_000 + IDLE_MS + 60_000); // ficou parado: só conta até o limite
  assert.equal(c.activeMs, 30_000 + IDLE_MS);
  assert.equal(isPaused(c, 30_000 + IDLE_MS + 60_000), true);
});

test('relógio: segundo plano não conta e formata mm:ss', () => {
  let c = newClock(0);
  c = tick(c, 20_000, false);
  assert.equal(c.activeMs, 0);
  assert.equal(formatClock(125_000), '2:05');
});

import { rebase } from '../src/modules/reader/clock';

test('relógio: voltar do segundo plano recomeça sem somar o tempo fora', () => {
  let c = newClock(0);
  c = tick(c, 10_000, true); // leu 10 s e saiu
  c = rebase(c, 10_000 + 60_000); // ficou 60 s fora; ao voltar, recomeça daqui
  assert.equal(c.activeMs, 10_000);
  c = tick(c, 10_000 + 60_000 + 5_000, true);
  assert.equal(c.activeMs, 15_000);
});
