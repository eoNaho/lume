import type { Dict } from '../../types';

export const organizerEn = {
  'organizer.title': 'Organize library',
  'organizer.subtitle': ({ n }) => `${n} books in your library`,
  'organizer.open': 'Organize',
  'organizer.books.title': 'Books',
  'organizer.books.hint': 'Select multiple books to edit details, add them to collections, or remove them.',
  'organizer.books.action': 'Select and edit books',
  'organizer.collections.title': 'Collections',
  'organizer.collections.hint': 'Create your own lists or browse automatic groups by genre, author, series, and more.',
  'organizer.collections.action': 'Create and organize collections',
  'organizer.duplicates.title': ({ n }) => `Review possible duplicates · ${n}`,
  'organizer.duplicates.hint': 'Check repeated ISBNs and other issues before deleting any book.',
  'organizer.diagnostics': 'View full diagnostics',
  'organizer.reason.isbn': 'Same ISBN',
  'organizer.reason.file': 'Same filename and size, when available',
  'organizer.reason.title': 'Same title and author; may be another edition',
  'organizer.reviewBook': 'View this book',
  'organizer.bookInfo': ({ pages, read }) => `${pages} pages · ${read} read`,
} satisfies Dict;
