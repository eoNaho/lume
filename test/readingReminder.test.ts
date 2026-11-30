import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBackup, parseBackup } from '../src/data/backup';
import { lastHighlightFor, makeReadingReminder, readingPlace, READING_REMINDERS } from '../src/domain/readingReminder';
import type { Note } from '../src/domain/types';

test('o backup preserva a frase, a posição e a data do lembrete editado', () => {
  const initial = makeReadingReminder('book-1', ' A carta. ', { page: 7, chapter: 'Capítulo II' }, 100);
  const edited = makeReadingReminder('book-1', 'Clara encontrou a segunda carta.', { page: 12, chapter: 'Capítulo III' }, 200);
  assert.equal(initial.id, edited.id);
  assert.equal(initial.text, 'A carta.');
  const saved = buildBackup({ [READING_REMINDERS]: [edited] });
  assert.deepEqual(parseBackup(saved, [READING_REMINDERS]).collections[READING_REMINDERS], [edited]);
  assert.equal(readingPlace(edited.position), 'Capítulo III');
  assert.equal(readingPlace({ page: 8 }), 'Página 8');
  assert.throws(() => makeReadingReminder('book-1', '   ', { page: 0 }));
});

test('um livro antigo com grifo ganha contexto sem precisar de lembrete', () => {
  const highlight: Note = { id: 'n1', bookId: 'book-1', kind: 'highlight', quote: 'A segunda carta', page: 12, createdAt: 1 };
  const notes: Note[] = [highlight, { ...highlight, kind: 'note', createdAt: 2 }, { ...highlight, bookId: 'book-2', createdAt: 3 }];
  assert.equal(lastHighlightFor(notes, 'book-1'), highlight);
  assert.equal(lastHighlightFor(notes, 'book-3'), undefined);
});
