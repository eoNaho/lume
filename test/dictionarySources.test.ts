import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dicionarioAbertoUrl, parseDicionarioAberto } from '../src/data/dictionary/dicionarioAberto';
import { parseDictionaryUrl } from '../src/data/dictionary/sources';

// forma da resposta real de https://api.dicionario-aberto.net/word/casa (texto encurtado)
const CASA = [
  {
    word_id: 25897,
    normalized: 'casa',
    sense: 1,
    xml:
      '<entry id="casa">\n<form>\n<orth>Casa</orth>\n</form>\n<sense>\n<gramGrp>f.</gramGrp>\n<def>\n' +
      'Edifício para habitação: _uma casa moderna_.\nMorada, moradia, vivenda: _vou para minha casa_.\nFamília: _é da casa de Bragança_.\n</def>\n</sense>\n' +
      '<sense ast="1">\n<def>\n_Casa de saúde_, hospital &amp; clínica.\n</def>\n</sense>\n</entry>',
  },
  { word_id: 25898, normalized: 'casa', sense: 1, xml: '<entry id="casa2"><form><orth>Casa</orth></form><sense><gramGrp>v. t.</gramGrp><def>\nDar casa a.\n</def></sense></entry>' },
];

test('Dicionário Aberto: classe por extenso, definições uma por linha e itálico limpo', () => {
  const r = parseDicionarioAberto(CASA)!;
  assert.equal(r[0].heading, 'Substantivo feminino');
  assert.deepEqual(r[0].lines, ['Edifício para habitação: uma casa moderna.', 'Morada, moradia, vivenda: vou para minha casa.', 'Família: é da casa de Bragança.']);
});

test('Dicionário Aberto: sentido sem classe continua o anterior e entidades são decodificadas', () => {
  const r = parseDicionarioAberto(CASA)!;
  assert.equal(r[1].heading, 'Substantivo feminino');
  assert.deepEqual(r[1].lines, ['Casa de saúde, hospital & clínica.']);
});

test('Dicionário Aberto: outro verbete da mesma palavra vira outra seção, e o total é limitado', () => {
  const r = parseDicionarioAberto(CASA)!;
  assert.equal(r[2].heading, 'Verbo transitivo');
  assert.ok(r.reduce((n, s) => n + s.lines.length, 0) <= 8);
  const many = [{ xml: `<entry><sense><def>\n${Array.from({ length: 30 }, (_, i) => `def ${i}`).join('\n')}\n</def></sense></entry>` }];
  assert.equal(parseDicionarioAberto(many)!.reduce((n, s) => n + s.lines.length, 0), 8);
});

test('Dicionário Aberto: resposta vazia, estranha ou sem def dá null', () => {
  assert.equal(parseDicionarioAberto([]), null);
  assert.equal(parseDicionarioAberto({}), null);
  assert.equal(parseDicionarioAberto(null), null);
  assert.equal(parseDicionarioAberto([{ xml: 42 }, { xml: '<entry><sense></sense></entry>' }]), null);
});

test('Dicionário Aberto: a palavra vai codificada na URL', () => {
  assert.equal(dicionarioAbertoUrl('ação'), 'https://api.dicionario-aberto.net/word/a%C3%A7%C3%A3o');
  assert.equal(dicionarioAbertoUrl('a/b?c'), 'https://api.dicionario-aberto.net/word/a%2Fb%3Fc');
});

test('link do GitHub (blob) vira o arquivo bruto', () => {
  const s = parseDictionaryUrl('https://github.com/dono/repo/blob/main/dados/pt.json');
  assert.equal(s.url, 'https://raw.githubusercontent.com/dono/repo/main/dados/pt.json');
  assert.equal(s.filename, 'pt.json');
  assert.equal(parseDictionaryUrl('https://github.com/dono/repo/raw/refs/heads/main/pt.tsv').url, 'https://raw.githubusercontent.com/dono/repo/refs/heads/main/pt.tsv');
});

test('link bruto e de outro site passam como estão; nome sem extensão ganha .txt', () => {
  assert.equal(parseDictionaryUrl('https://raw.githubusercontent.com/a/b/main/x.json').url, 'https://raw.githubusercontent.com/a/b/main/x.json');
  assert.equal(parseDictionaryUrl('https://exemplo.org/dic/palavras').filename, 'palavras.txt');
  assert.equal(parseDictionaryUrl('https://exemplo.org/dic/Meu%20Dic.tsv').filename, 'Meu Dic.tsv');
});

test('links inválidos dão erro em português', () => {
  assert.throws(() => parseDictionaryUrl('não é link'), /não parece um link/);
  assert.throws(() => parseDictionaryUrl('http://exemplo.org/x.json'), /https/);
  assert.throws(() => parseDictionaryUrl('https://user:senha@exemplo.org/x.json'), /usuário e senha/);
  assert.throws(() => parseDictionaryUrl('https://github.com/dono/repo'), /página do GitHub/);
  assert.throws(() => parseDictionaryUrl('https://github.com/dono/repo/tree/main/dados'), /página do GitHub/);
  assert.throws(() => parseDictionaryUrl('https://exemplo.org/dic.tar.xz'), /compactado/);
  assert.throws(() => parseDictionaryUrl('https://exemplo.org/dic.zip'), /compactado/);
});
