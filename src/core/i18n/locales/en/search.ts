import type { LocaleDict } from '../../core';

/** Busca na biblioteca. */
export const searchEn: LocaleDict = {
  'search.title': 'Search library',
  'search.inputLabel': 'Search books, notes and vocabulary',
  'search.placeholder': 'Title, passage, note or word',
  'search.scope.book': 'This book',
  'search.scope.library': 'Whole library',
  'search.history.title': 'Recent searches',
  'search.history.clear': 'Clear',
  'search.sources.open': 'Search the sources',
  'search.inBook': 'Search this book',
  'search.clear': 'Clear search',

  'search.indexTitle': 'Search index',
  'search.indexError': 'The last index update failed.',
  'search.indexing': ({ done, total }) => `Indexing ${done} of ${total} books…`,
  'search.indexStale': 'An index update is pending.',
  'search.indexChecked': ({ done, total, date }) => `${done} of ${total} with indexed text. Checked on ${date}.`,
  'search.indexUnchecked': 'The index has not been checked in this session yet.',
  'search.skipped': ({ n }) => `${n} ${Number(n) === 1 ? 'book' : 'books'} without indexed text. Scanned PDFs with only images are left out of search.`,
  'search.reindex': 'Reindex books',
  'search.indexingShort': ({ done, total }) => `Indexing books · ${done} of ${total}`,
  'search.indexReady': ({ done, total, skipped }) => `${done} of ${total} in this device’s index${Number(skipped) ? ` · ${skipped} without indexed text` : ''}`,
  'search.updateError': 'Could not update the index.',
  'search.pdfHint': 'PDF search uses the document text. Image-only or password-protected PDFs have no searchable passages.',
  'search.indexNow': 'Index now',

  'search.empty.query': 'Type at least two letters to search.',
  'search.empty.searching': 'Searching…',
  'search.empty.indexError': 'Couldn’t query the index.',
  'search.empty.running': 'No results in the indexed books yet.',
  'search.empty.noBooks': 'No book is indexed. Download an EPUB, TXT or text PDF on this device.',
  'search.empty.none': 'No results found.',

  'search.section.books': 'Books',
  'search.section.notes': 'Highlights and notes',
  'search.section.vocabulary': 'Vocabulary',

  'search.footer.indexError': 'Couldn’t query the books index.',
  'search.footer.searching': 'Searching inside books…',
  'search.bookA11y': ({ title, author }) => `Open ${title}, by ${author}`,
  'search.removedBook': 'Removed book',
  'search.wordA11y': ({ word }) => `Vocabulary: ${word}`,
  'search.noteA11y': ({ title }) => `Note in ${title}`,
  'search.passageA11y': ({ label }) => `Passage in ${label}`,
  'search.passageHint': 'Opens the book at the found passage',
};
