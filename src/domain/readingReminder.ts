import type { Note, ReadingPosition, ReadingReminder } from './types';

export const READING_REMINDERS = 'reading-reminders';
export const REMINDER_LENGTH = 360;

export function makeReadingReminder(bookId: string, text: string, position: ReadingPosition, now = Date.now()): ReadingReminder {
  const clean = text.trim().slice(0, REMINDER_LENGTH);
  if (!clean) throw new Error('Escreva o que quer lembrar.');
  return { id: bookId, bookId, text: clean, position, updatedAt: now };
}

export function lastHighlightFor(notes: readonly Note[], bookId: string) {
  return notes.reduce<Note | undefined>((latest, note) => {
    if (note.bookId === bookId && note.kind === 'highlight' && note.quote.trim() && (!latest || latest.createdAt < note.createdAt)) return note;
    return latest;
  }, undefined);
}

export function readingPlace({ page, chapter }: ReadingPosition) {
  return chapter || (page > 0 ? `Página ${page}` : 'Início do livro');
}
