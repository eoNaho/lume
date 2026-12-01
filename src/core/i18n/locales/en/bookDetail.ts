import type { LocaleDict } from '../../core';

/** Detalhes do livro. */
export const bookDetailEn: LocaleDict = {
  'bookDetail.status.unread': 'Want to read',
  'bookDetail.status.reading': 'Reading',
  'bookDetail.status.finished': 'Read',
  'bookDetail.missing': 'This book is no longer in your library.',
  'bookDetail.readAgain': 'Read again',
  'bookDetail.continueReading': 'Keep reading',
  'bookDetail.start': 'Start reading',
  'bookDetail.removeFavorite': 'Remove from favorites',
  'bookDetail.addFavorite': 'Add to favorites',
  'bookDetail.pages': 'Pages',
  'bookDetail.status': 'Status',
  'bookDetail.rating': 'Rating',
  'bookDetail.about': 'About the book',
  'bookDetail.progress': 'Progress',
  'bookDetail.pagesOf': ({ read, total }) => `p. ${read} of ${total}`,
  'bookDetail.notes': 'See my notes for this book',
};
