import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatNumber, greetingKey, interpolate, plural, resolveLocale, setDictionaries, translate, type Msg } from '../src/core/i18n/core';
import { en } from '../src/core/i18n/locales/en';
import { es } from '../src/core/i18n/locales/es';
import { pt } from '../src/core/i18n/locales/pt';

const ptKeys = Object.keys(pt).sort();

test('todo idioma tem exatamente as mesmas chaves do português', () => {
  for (const [name, dict] of Object.entries({ en, es })) {
    const keys = Object.keys(dict).sort();
    const faltando = ptKeys.filter((k) => !keys.includes(k));
    const sobrando = keys.filter((k) => !ptKeys.includes(k));
    assert.deepEqual(faltando, [], `${name} sem tradução para: ${faltando.slice(0, 8).join(', ')}`);
    assert.deepEqual(sobrando, [], `${name} com chave que não existe em pt: ${sobrando.slice(0, 8).join(', ')}`);
  }
});

test('nenhuma mensagem fica vazia e todas produzem texto', () => {
  for (const [name, dict] of Object.entries({ pt, en, es })) {
    for (const key of ptKeys) {
      const msg = (dict as Record<string, Msg>)[key];
      assert.ok(msg !== undefined, `${name}.${key} ausente`);
      const out: string = typeof msg === 'function' ? msg({ n: 2, name: 'Ana', page: 7 }) : msg;
      assert.equal(typeof out, 'string');
      assert.ok(out.length > 0, `${name}.${key} vazia`);
    }
  }
});

test('interpola marcadores e preserva os desconhecidos', () => {
  assert.equal(interpolate('Olá, {name}!', { name: 'Ana' }), 'Olá, Ana!');
  assert.equal(interpolate('{a} + {b}', { a: 1, b: 2 }), '1 + 2');
  assert.equal(interpolate('{falta}', {}), '{falta}');
  assert.equal(interpolate('sem marcador', { x: 1 }), 'sem marcador');
});

test('traduz no idioma pedido, cai para o português e devolve a chave quando não existe', () => {
  setDictionaries({ pt, en, es });
  assert.equal(translate('en', 'common.cancel'), 'Cancel');
  assert.equal(translate('es', 'common.cancel'), 'Cancelar');
  assert.equal(translate('pt', 'common.cancel'), 'Cancelar');
  const parciais = { pt, en: { ...en, 'common.cancel': undefined }, es };
  setDictionaries(parciais);
  assert.equal(translate('en', 'common.cancel'), 'Cancelar');
  assert.equal(translate('en', 'chave.inexistente'), 'chave.inexistente');
  setDictionaries({ pt, en, es });
});

test('plurais respondem ao número em cada idioma', () => {
  setDictionaries({ pt, en, es });
  assert.equal(translate('pt', 'common.units.page', { n: 1 }), '1 página');
  assert.equal(translate('pt', 'common.units.page', { n: 3 }), '3 páginas');
  assert.equal(translate('en', 'common.units.page', { n: 1 }), '1 page');
  assert.equal(translate('en', 'common.units.page', { n: 3 }), '3 pages');
  assert.equal(plural(1, 'livro', 'livros'), 'livro');
  assert.equal(plural(0, 'livro', 'livros'), 'livros');
});

test('idioma do aparelho: preferência manda, senão a primeira língua conhecida, senão português', () => {
  assert.equal(resolveLocale('en', ['pt-BR']), 'en');
  assert.equal(resolveLocale('system', ['en-US', 'pt-BR']), 'en');
  assert.equal(resolveLocale('system', ['es-419']), 'es');
  assert.equal(resolveLocale('system', ['pt-BR']), 'pt');
  assert.equal(resolveLocale('system', ['fr-FR', 'de']), 'pt');
  assert.equal(resolveLocale('system', []), 'pt');
  assert.equal(resolveLocale(undefined, ['en']), 'en');
  assert.equal(resolveLocale('xx' as never, ['es']), 'es');
});

test('saudação pela hora do dia', () => {
  assert.equal(greetingKey(3), 'common.greeting.dawn');
  assert.equal(greetingKey(9), 'common.greeting.morning');
  assert.equal(greetingKey(15), 'common.greeting.afternoon');
  assert.equal(greetingKey(22), 'common.greeting.evening');
});

test('números e datas seguem o idioma', () => {
  assert.equal(formatNumber(12345, 'en'), '12,345');
  assert.match(formatNumber(12345, 'pt'), /12\.345/);
  assert.match(formatNumber(12345, 'es'), /12\.345/);
});

test('português escrito sem acento nas mensagens não volta', () => {
  // só palavras que não existem sem acento em português (evita falso positivo com "para", "esta"...)
  const semAcento = /\b(nao|possivel|voce|voces|invalido|invalida|obrigatorio|permissao|usuario|usuaria|configuracao|configuracoes|conexao|selecao|atualizacao|sincronizacao|notificacao|exportacao|importacao|descricao|informacao|informacoes|opcao|opcoes|ultimo|ultima|ultimos|titulo|pagina|paginas|numero|codigo|versao|sessao|nenhuma ha)\b/i;
  const achados: string[] = [];
  for (const [key, msg] of Object.entries(pt) as [string, Msg][]) {
    const out: string = typeof msg === 'function' ? msg({ n: 2, name: 'Ana', page: 7, title: 'T', series: 1 }) : msg;
    const m = semAcento.exec(out);
    if (m) achados.push(`${key}: "${m[0]}"`);
  }
  assert.deepEqual(achados, [], `texto sem acento em pt: ${achados.slice(0, 8).join('; ')}`);
});
