import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notesToObsidian, notesToVault, vaultFileName } from '../src/modules/notes/markdown';
import type { Note } from '../src/domain/types';

const note = (id: string, bookId: string, page: number, quote: string, extra: Partial<Note> = {}): Note =>
  ({ id, bookId, page, quote, kind: 'highlight', createdAt: Date.UTC(2025, 0, 5, 12), ...extra }) as Note;
const book = { id: 'a', title: 'O Hobbit: ida e volta?', author: 'J. R. R. Tolkien', genre: 'Fantasia', rating: 5, tags: ['clássico'] };

test('obsidian: propriedades, autor como link e callout por grifo, em ordem de página', () => {
  const { name, content } = notesToObsidian(book, [note('2', 'a', 9, 'segundo'), note('1', 'a', 3, 'primeiro\nlinha', { text: 'minha nota', color: 'yellow' })]);
  assert.equal(name, 'O Hobbit ida e volta.md');
  assert.match(content, /^---\ntitle: "O Hobbit: ida e volta\?"\nauthor: "J. R. R. Tolkien"\nrating: 5\nhighlights: 2\ntags: \[lume, classico, fantasia\]\nsource: lume\n---/);
  assert.match(content, /por \[\[J\. R\. R\. Tolkien\]\]/);
  assert.ok(content.indexOf('primeiro') < content.indexOf('segundo'));
  assert.match(content, /> \[!quote\] pág\. 3 · 2025-01-05 · 🟨\n> primeiro\n> linha\n\nminha nota/);
});

test('obsidian: aspas e barras no título não quebram o YAML; nome de arquivo sem caracteres proibidos', () => {
  const { content } = notesToObsidian({ ...book, title: 'Ele disse "oi" \\ tchau' }, [note('1', 'a', 0, 'x')]);
  assert.match(content, /title: "Ele disse \\"oi\\" \\\\ tchau"/);
  assert.equal(vaultFileName('a/b:c*d?e#f'), 'a b c d e f');
  assert.equal(vaultFileName('///'), 'Livro');
});

test('cofre: pula livros sem notas e não deixa dois livros de mesmo título se sobrescreverem', () => {
  const files = notesToVault(
    [{ ...book, id: 'a' }, { ...book, id: 'b' }, { ...book, id: 'c', title: 'Sem notas' }],
    [note('1', 'a', 1, 'x'), note('2', 'b', 1, 'y')],
  );
  assert.deepEqual(files.map((f) => f.name), ['O Hobbit ida e volta.md', 'O Hobbit ida e volta (2).md']);
});
