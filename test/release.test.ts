import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  apkName, compareVersions, groupCommits, nextVersion, nextVersionCode, parseArgs, parseSubject, prependChangelog, renderEntry,
} from '../scripts/release-lib';

test('versão: patch, minor, major e explícita', () => {
  assert.equal(nextVersion('0.1.0', 'patch'), '0.1.1');
  assert.equal(nextVersion('0.1.9', 'minor'), '0.2.0');
  assert.equal(nextVersion('1.4.2', 'major'), '2.0.0');
  assert.equal(nextVersion('0.1.0', '1.0.0'), '1.0.0');
});

test('versão: recusa explícita que não é maior e formato inválido', () => {
  assert.throws(() => nextVersion('1.0.0', '1.0.0'), /não é maior/);
  assert.throws(() => nextVersion('1.0.0', '0.9.0'), /não é maior/);
  assert.throws(() => nextVersion('1.0', 'patch'), /inválida/);
  assert.equal(compareVersions('1.10.0', '1.9.0'), 1); // compara números, não texto
});

test('versionCode sempre sobe e o nome do APK leva versão e código', () => {
  assert.equal(nextVersionCode(1), 2);
  assert.equal(nextVersionCode(undefined as unknown as number), 1);
  assert.equal(apkName('0.2.0', 7), 'lume-v0.2.0-7.apk');
});

test('commit: entende tipo, escopo e mensagem fora do padrão', () => {
  assert.deepEqual(parseSubject('feat(leitor): sumário do EPUB'), { type: 'feat', scope: 'leitor', text: 'sumário do EPUB' });
  assert.deepEqual(parseSubject('fix!: quebra tudo'), { type: 'fix', scope: '', text: 'quebra tudo' });
  assert.equal(parseSubject('update readme banner image').type, '');
});

test('changelog: agrupa por tipo, na ordem certa, e ignora merge e release', () => {
  const sections = groupCommits([
    { hash: 'a', subject: 'fix: barra de abas sem mola' },
    { hash: 'b', subject: 'feat(leitor): busca no texto' },
    { hash: 'c', subject: 'Merge pull request #2 from x/y' },
    { hash: 'd', subject: 'chore(release): v0.1.1' },
    { hash: 'e', subject: 'perf: capas mais leves' },
    { hash: 'f', subject: 'update readme banner image' },
  ]);
  assert.deepEqual(sections.map((s) => s.title), ['Novidades', 'Correções', 'Desempenho', 'Outras mudanças']);
  assert.deepEqual(sections[0].items, ['**leitor:** Busca no texto']);
  assert.equal(sections.flatMap((s) => s.items).length, 4); // merge e release ficaram de fora
  const md = renderEntry('0.2.0', '2026-11-29', sections);
  assert.match(md, /^## 0\.2\.0 · 2026-11-29/);
  assert.match(md, /### Novidades\n\n- \*\*leitor:\*\* Busca no texto/);
  assert.match(renderEntry('0.2.0', 'x', []), /Sem mudanças registradas/);
});

test('changelog: entrada nova vai no topo, abaixo do cabeçalho, e não duplica', () => {
  const first = prependChangelog('', renderEntry('0.1.1', 'd1', [{ title: 'Correções', items: ['A'] }]), '0.1.1');
  assert.match(first, /^# Changelog/);
  const second = prependChangelog(first, renderEntry('0.2.0', 'd2', [{ title: 'Novidades', items: ['B'] }]), '0.2.0');
  assert.ok(second.indexOf('## 0.2.0') < second.indexOf('## 0.1.1'));
  assert.equal(prependChangelog(second, renderEntry('0.2.0', 'd3', []), '0.2.0'), second);
});

test('argumentos: padrão, subcomandos, opções e erros', () => {
  assert.equal(parseArgs([]).bump, 'patch');
  assert.equal(parseArgs(['minor', '--dry-run']).dryRun, true);
  assert.equal(parseArgs(['1.2.3']).bump, '1.2.3');
  assert.equal(parseArgs(['build']).command, 'build');
  assert.equal(parseArgs(['--help']).command, 'help');
  assert.equal(parseArgs(['--github']).push, true); // release no GitHub implica subir a tag
  assert.throws(() => parseArgs(['--nada']), /desconhecida/);
  assert.throws(() => parseArgs(['abacate']), /Não entendi/);
  assert.throws(() => parseArgs(['patch', 'minor']), /a mais/);
  assert.throws(() => parseArgs(['--push', '--no-git']), /precisam do commit/);
});

import { compareUrl, renderReleaseNotes, repoWebUrl } from '../scripts/release-lib';

test('release: URL do repositório a partir do remote (https e ssh)', () => {
  assert.equal(repoWebUrl('https://github.com/eoNaho/lume.git'), 'https://github.com/eoNaho/lume');
  assert.equal(repoWebUrl('git@github.com:eoNaho/lume.git'), 'https://github.com/eoNaho/lume');
  assert.equal(repoWebUrl('https://usuario@github.com/eoNaho/lume'), 'https://github.com/eoNaho/lume');
  assert.equal(repoWebUrl(null), null);
  assert.equal(repoWebUrl('isso não é remote'), null);
  assert.equal(compareUrl('https://github.com/a/b', 'v0.1.0', 'v0.2.0'), 'https://github.com/a/b/compare/v0.1.0...v0.2.0');
  assert.equal(compareUrl('https://github.com/a/b', null, 'v0.2.0'), null); // primeira versão: não há com o que comparar
});

test('release: descrição com mudanças, instalação, arquivo e link de comparação', () => {
  const notes = renderReleaseNotes({
    version: '0.2.0',
    sections: [{ title: 'Novidades', items: ['**leitor:** Busca no texto'] }, { title: 'Correções', items: ['Barra de abas'] }],
    compare: 'https://github.com/a/b/compare/v0.1.0...v0.2.0',
    apk: { name: 'lume-v0.2.0-3.apk', size: 40 * 1024 * 1024, sha256: 'ab12' },
  });
  assert.match(notes, /^## Lume 0\.2\.0\n\n### Novidades\n\n- \*\*leitor:\*\* Busca no texto/);
  assert.match(notes, /### Correções\n\n- Barra de abas/);
  assert.match(notes, /Como instalar/);
  assert.match(notes, /`lume-v0\.2\.0-3\.apk` · 40\.0 MB/);
  assert.match(notes, /SHA-256:\*\* `ab12`/);
  assert.match(notes, /compare\/v0\.1\.0\.\.\.v0\.2\.0/);
});

test('release: descrição sem mudanças, sem APK e sem comparação continua válida', () => {
  const notes = renderReleaseNotes({ version: '1.0.0', sections: [] });
  assert.match(notes, /Sem mudanças registradas/);
  assert.doesNotMatch(notes, /SHA-256|Todas as mudanças/);
});

import { cmakeInitScript, pickCmakeVersion } from '../scripts/release-lib';

test('CMake: escolhe o 3.x mais novo a partir de 3.31 e ignora o 4.x e os antigos', () => {
  assert.equal(pickCmakeVersion(['3.22.1', '3.30.4', '3.31.6', '4.0.2']), '3.31.6');
  assert.equal(pickCmakeVersion(['3.31.1', '3.31.10', '3.32.0']), '3.32.0');
  assert.equal(pickCmakeVersion(['3.31.2', '3.31.10']), '3.31.10'); // compara números, não texto
  assert.equal(pickCmakeVersion(['3.22.1', '3.30.4']), null);
  assert.equal(pickCmakeVersion(['4.0.2', 'abc']), null);
  assert.equal(pickCmakeVersion([]), null);
});

test('CMake: o script do Gradle fixa a versão pedida', () => {
  const s = cmakeInitScript('3.31.6');
  assert.match(s, /version = '3\.31\.6'/);
  assert.match(s, /allprojects/);
});

test('versão beta: primeira beta da próxima correção, depois sobe o número, e patch fecha a versão', () => {
  assert.equal(nextVersion('0.2.9', 'beta'), '0.2.10-beta.1');
  assert.equal(nextVersion('0.2.10-beta.1', 'beta'), '0.2.10-beta.2');
  assert.equal(nextVersion('0.2.10-beta.2', 'patch'), '0.2.10');
  assert.equal(nextVersion('0.2.10-beta.2', 'minor'), '0.3.0');
  assert.equal(nextVersion('0.2.9', '0.3.0-beta.1'), '0.3.0-beta.1');
});

test('versão beta: vem antes da final e a ordem entre betas é numérica', () => {
  assert.equal(compareVersions('0.2.10-beta.9', '0.2.10'), -1);
  assert.equal(compareVersions('0.2.10-beta.10', '0.2.10-beta.9'), 1);
  assert.equal(compareVersions('0.2.10', '0.2.10'), 0);
  assert.equal(compareVersions('0.2.9', '0.2.10-beta.1'), -1);
  assert.throws(() => nextVersion('0.2.10', '0.2.10-beta.1'), /não é maior/);
  assert.equal(parseArgs(['beta']).bump, 'beta');
  assert.equal(parseArgs(['0.3.0-beta.2']).bump, '0.3.0-beta.2');
});
