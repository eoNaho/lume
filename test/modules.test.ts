import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { camel, importedFolders, pascal, registerInIndex, validName } from '../scripts/scaffold';

const root = path.resolve(__dirname, '..', 'src', 'modules');
const indexSrc = fs.readFileSync(path.join(root, 'index.ts'), 'utf8');

test('todo módulo em src/modules está registrado (e vice-versa)', () => {
  const dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  const imported = importedFolders(indexSrc).sort();
  assert.deepEqual(imported, dirs, 'pasta sem registro, ou registro sem pasta');
  for (const d of dirs) assert.ok(fs.existsSync(path.join(root, d, 'index.ts')), `${d}/index.ts faltando`);
});

test('ids são únicos e dependsOn aponta para módulos que existem', () => {
  const ids = new Map<string, string[]>();
  for (const d of fs.readdirSync(root, { withFileTypes: true }).filter((x) => x.isDirectory())) {
    const src = fs.readFileSync(path.join(root, d.name, 'index.ts'), 'utf8');
    const id = src.match(/\bid:\s*'([\w-]+)'/)?.[1];
    assert.ok(id, `${d.name}: sem id`);
    const deps = [...(src.match(/dependsOn:\s*\[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([\w-]+)'/g)].map((m) => m[1]);
    assert.ok(!ids.has(id), `id repetido: ${id}`);
    ids.set(id, deps);
  }
  for (const [id, deps] of ids) for (const dep of deps) assert.ok(ids.has(dep), `${id} depende de "${dep}", que não existe`);
});

test('nomes do gerador', () => {
  assert.ok(validName('metas-semanais') && validName('tema2'));
  assert.ok(!validName('Metas') && !validName('a_b') && !validName('-a') && !validName(''));
  assert.equal(camel('metas-semanais'), 'metasSemanais');
  assert.equal(pascal('metas-semanais'), 'MetasSemanais');
});

test('registrar é idempotente e mantém a lista válida', () => {
  const once = registerInIndex(indexSrc, 'metas-semanais');
  const lf = once.replace(/\r\n/g, '\n');
  assert.match(lf, /^import metasSemanais from '\.\/metas-semanais';$/m);
  assert.match(lf, /^  metasSemanais,\n\];/m);
  assert.equal(registerInIndex(once, 'metas-semanais'), once);
});
