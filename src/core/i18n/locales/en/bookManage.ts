import type { LocaleDict } from '../../core';

/** Opções do livro: nota, status, editar e apagar. */
export const bookManageEn: LocaleDict = {
  'bookManage.backToShelf': 'Back to the shelf',
  'bookManage.gone': 'This book is no longer on your shelf.',
  'bookManage.deleteTitle': ({ title }) => `Delete "${title}"?`,
  'bookManage.deleteMessage': 'The book leaves your shelf and collections. Its notes, reminder and the file on this device are removed too. You can undo right after. This also deletes progress and bookmarks.',
  'bookManage.deleteConfirm': 'Delete',
  'bookManage.deleted': ({ title }) => `"${title}" deleted`,
  'bookManage.restoreFailed': 'Could not restore the book.',
  'bookManage.deleteFailed': 'Could not delete the book.',
  'bookManage.yourRating': 'Your rating',
  'bookManage.rateStars': ({ n }) => `Rate ${n} ${Number(n) === 1 ? 'star' : 'stars'}`,
  'bookManage.markUnread': 'Mark as unread',
  'bookManage.markRead': 'Mark as read',
  'bookManage.editData': 'Edit details',
  'bookManage.deleteBook': 'Delete book',
  'bookManage.editTitle': 'Edit book',
  'bookManage.field.genre': 'Genre',
  'bookManage.field.pages': 'Pages',
  'bookManage.field.series': 'Series (optional)',
  'bookManage.field.seriesIndex': 'Number in series',
  'bookManage.field.tags': 'Tags separated by commas',
  'bookManage.invalidVolume': 'Enter a number greater than zero or leave it blank.',
};
