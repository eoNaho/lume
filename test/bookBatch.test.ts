import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { WRITE_LOCAL_BATCH } from '../src/data/docWrites';
import { planBookBatch, planBookBatchUndo, type BatchSnapshot } from '../src/domain/bookBatch';
import type { Book } from '../src/domain/types';

const book = (id: string, extra: Partial<Book> = {}): Book => ({
  id, title: id, author: '', genre: 'Romance', description: '', pages: 100, read: 0, rating: 0,
  format: 'epub', cover: { bg: '#111111', fg: '#EEEEEE', shape: 'arch' }, addedAt: 1, ...extra,
});
const snapshot = (values: Partial<BatchSnapshot> = {}): BatchSnapshot => ({
  books: [], progress: [], listening: [], collections: [], notes: [], bookmarks: [], readingReminders: [], ...values,
});

test('autor e série em lote podem ser desfeitos sem alterar o volume nem edições posteriores', () => {
  const original = book('a', { author: 'J. K. Rowling', series: 'Harry potter', seriesIndex: 3 });
  for (const action of [{ kind: 'author' as const, value: ' J.K. Rowling ' }, { kind: 'series' as const, value: ' Harry Potter ' }]) {
    const plan = planBookBatch(snapshot({ books: [original] }), ['a'], action, 1);
    const changed = plan.changes[0].after as Book;
    assert.equal(changed.seriesIndex, 3);
    assert.deepEqual(planBookBatchUndo(snapshot({ books: [{ ...changed, rating: 5 }] }), plan)[0].doc, { ...original, rating: 5 });
    const edited = { ...changed, [action.kind]: 'Outra alteração' };
    assert.equal(planBookBatchUndo(snapshot({ books: [edited] }), plan).length, 0);
  }
});

test('50 livros mudam de gênero em um lote, sem repetir ids e sem recriar livro removido', () => {
  const books = Array.from({ length: 50 }, (_, i) => book('id' + i));
  const ids = books.map(({ id }) => id);
  const plan = planBookBatch(snapshot({ books }), [...ids, ids[0], 'missing'], { kind: 'genre', value: '  Ficção  ' }, 10);
  assert.equal(plan.count, 50);
  assert.equal(plan.changes.length, 50);
  assert.ok(plan.changes.every(({ after }) => (after as Book).genre === 'Ficção'));
  const applied = plan.changes.slice(1).map(({ after }) => ({ ...after as Book, rating: 4 }));
  applied[0].genre = 'Outro gênero';
  const undo = planBookBatchUndo(snapshot({ books: applied }), plan);
  assert.equal(undo.length, 48);
  assert.ok(undo.every(({ doc }) => (doc as Book).genre === 'Romance' && (doc as Book).rating === 4));
});

test('tags são adicionadas ou retiradas sem apagar as demais e a fila respeita o status', () => {
  const library = snapshot({ books: [book('a', { tags: ['Fantasia', 'Coleção'] }), book('b', { read: 20 })] });
  const ids = ['a', 'b'];
  const add = planBookBatch(library, ids, { kind: 'tags', value: 'fantasia, escola', include: true }, 10);
  assert.deepEqual((add.changes[0].after as Book).tags, ['Fantasia', 'Coleção', 'escola']);
  const remove = planBookBatch(library, ids, { kind: 'tags', value: 'fantasia', include: false }, 10);
  assert.deepEqual((remove.changes[0].after as Book).tags, ['Coleção']);
  const queue = planBookBatch(library, ids, { kind: 'queue', value: true }, 10);
  assert.equal(queue.count, 1);
  assert.equal((queue.changes[0].after as Book).queuedAt, 10);
});

test('apagar e desfazer mantém o conteúdo anterior e outras mudanças na coleção', () => {
  const a = book('a');
  const b = book('b');
  const c = book('c');
  const collection = { id: 'favorites', name: 'Pasta', color: '', onColor: '', bookIds: ['a', 'b'] };
  const note = { id: 'n', bookId: 'a', kind: 'highlight' as const, quote: 'trecho', page: 1, createdAt: 10 };
  const mark = { id: 'm', bookId: 'a', page: 2, createdAt: 10 };
  const plan = planBookBatch(snapshot({ books: [a, b, c], collections: [collection], notes: [note], bookmarks: [mark] }), ['a'], { kind: 'delete' }, 10);
  assert.deepEqual(plan.deletedBooks, [a]);
  assert.deepEqual(plan.changes.map((change) => change.collection), ['books', 'collections', 'notes', 'bookmarks']);
  const edited = { ...collection, name: 'Novo nome', bookIds: ['b', 'c'] };
  const undo = planBookBatchUndo(snapshot({ books: [b, c], collections: [edited] }), plan);
  assert.deepEqual(undo.map(({ doc }) => doc), [a, { ...edited, bookIds: ['a', 'b', 'c'] }, note, mark]);
});

test('editar favoritos ou a coleção ignora livros que já estão no estado solicitado', () => {
  const a = book('a', { favorite: true });
  const b = book('b');
  const collection = { id: 'col', name: 'Pasta', color: '', onColor: '', bookIds: ['a'] };
  const library = snapshot({ books: [a, b], collections: [collection] });
  const favorite = planBookBatch(library, ['a', 'b'], { kind: 'favorite', value: true }, 10);
  assert.equal(favorite.count, 1);
  assert.equal((favorite.changes[0].after as Book).favorite, true);
  const add = planBookBatch(library, ['a', 'b'], { kind: 'collection', id: 'col', include: true }, 10);
  assert.equal(add.count, 1);
  const applied = { ...collection, bookIds: ['a', 'b'] };
  assert.deepEqual(add.changes[0].after, applied);
  assert.deepEqual(planBookBatchUndo(snapshot({ books: [a, b], collections: [applied] }), add), [
    { collection: 'collections', doc: collection },
  ]);
});

test('um lote persiste 50 documentos e respeita versões mais novas e tombstones', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE docs (collection TEXT, id TEXT, json TEXT, updated_at INTEGER, deleted INTEGER, dirty INTEGER, PRIMARY KEY(collection,id))');
    const write = db.prepare(WRITE_LOCAL_BATCH);
    const docs = Array.from({ length: 50 }, (_, i) => ({
      collection: 'books', id: String(i), json: JSON.stringify({ id: String(i), name: '"Uma ação"' }), updatedAt: 5, deleted: 0,
    }));
    assert.equal(write.run(JSON.stringify(docs)).changes, 50);
    const stale = { ...docs[0], updatedAt: 1, deleted: 1 };
    const removal = { ...docs[1], updatedAt: 6, deleted: 1, json: '{}' };
    assert.equal(write.run(JSON.stringify([stale, removal])).changes, 1);
    const stored = db.prepare('SELECT json, deleted, dirty FROM docs WHERE id = ?');
    assert.equal(stored.get('0')?.deleted, 0);
    assert.equal(stored.get('1')?.deleted, 1);
    assert.equal(stored.get('1')?.json, docs[1].json);
    assert.equal(stored.get('1')?.dirty, 1);
  } finally {
    db.close();
  }
});

test('exclusão e desfazer incluem as posições de leitura e áudio apenas dos selecionados', () => {
  const progress = { id: 'a', read: 7, lastReadAt: 1 };
  const listening = { id: 'a', track: 1, position: 22, updatedAt: 1 };
  const plan = planBookBatch(snapshot({ books: [book('a'), book('b')], progress: [progress, { ...progress, id: 'b' }], listening: [listening] }), ['a'], { kind: 'delete' }, 2);
  assert.deepEqual(plan.changes.map(c => c.before), [book('a'), progress, listening]);
  const undo = planBookBatchUndo(snapshot({ listening: [{ ...listening, position: 30 }] }), plan);
  assert.deepEqual(undo.map(w => w.doc), [book('a'), progress]);
});
