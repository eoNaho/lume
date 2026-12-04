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
  'bookDetail.listen': 'Listen',
  'bookDetail.continueListening': 'Keep listening',
  'bookDetail.listenAgain': 'Listen again',
  'bookDetail.removeFavorite': 'Remove from favorites',
  'bookDetail.addFavorite': 'Add to favorites',
  'bookDetail.pages': 'Pages',
  'bookDetail.narratedBy': 'Narrated by {name}',
  'bookDetail.duration': 'Length',
  'bookDetail.durationValue': ({ n }) => `${Math.floor(Number(n) / 60) ? `${Math.floor(Number(n) / 60)} h ` : ''}${Number(n) % 60} min`,
  'bookDetail.status': 'Status',
  'bookDetail.rating': 'Rating',
  'bookDetail.about': 'About the book',
  'bookDetail.progress': 'Progress',
  'bookDetail.pagesOf': ({ read, total }) => `p. ${read} of ${total}`,
  'bookDetail.minutesOf': ({ read, total }) => `${Math.floor(Number(read) / 60) ? `${Math.floor(Number(read) / 60)} h ` : ''}${Number(read) % 60} min of ${Math.floor(Number(total) / 60) ? `${Math.floor(Number(total) / 60)} h ` : ''}${Number(total) % 60} min`,
  'bookDetail.notes': 'See my notes for this book',
};
