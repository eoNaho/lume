import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

// O progresso de leitura mora na coleção `progress`; só os hooks de src/domain/books.ts o aplicam ao livro.
// Ler os livros direto da coleção mostra a página errada, então isso fica proibido fora dos lugares que montam a junção.
// a junção é feita aqui; WidgetsScreen só assina as coleções (os dados vêm de buildWidgetBundle, que aplica o progresso)
const ALLOWED = new Set(['src/domain/books.ts', 'src/domain/actions.ts', 'src/modules/home-widget/data.ts', 'src/modules/home-widget/WidgetsScreen.tsx']);
const DIRECT = [/useDocs<Book>\(\s*COLL\.books\s*\)/, /useDoc<Book>\(\s*COLL\.books/, /snapshot<Book>\(\s*COLL\.books\s*\)/];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

test('ninguém lê os livros sem o progresso aplicado (use useBooks/useBook/booksSnapshot)', () => {
  const offenders = files('src')
    .map((f) => f.split(path.sep).join('/'))
    .filter((f) => !ALLOWED.has(f) && DIRECT.some((re) => re.test(fs.readFileSync(f, 'utf8'))));
  assert.deepEqual(offenders, [], `leia os livros por @/domain/books em: ${offenders.join(', ')}`);
});
