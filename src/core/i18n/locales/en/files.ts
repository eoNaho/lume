import type { LocaleDict } from '../../core';

/** Importação e arquivos do livro. */
export const filesEn: LocaleDict = {
  'files.import': 'Import books',
  'files.duplicates.title': ({ n }) => `${n} already on your shelf`,
  'files.duplicates.body': 'Repeated ones will be skipped. Import only the new ones?',
  'files.duplicates.continue': 'Import new ones',
  'files.importing': 'Importing books',
  'files.importingProgress': ({ done, total }) => `Importing ${done} of ${total}`,
  'files.importFailed': "Couldn't import",

  'files.attach': 'Attach file',
  'files.searchSources': 'Search sources',
  'files.attaching': 'Attaching…',
  'files.upload': 'Send to server',
  'files.incomplete': 'Incomplete download. Try again.',
  'files.changed': 'The book, file or session changed. Check the details and try again.',
  'files.stalled': 'No data received for one minute. Try downloading again.',
  'files.download': 'Download to this device',
  'files.downloadCatalog': 'Download from catalog',
  'files.checkingCopy': 'Checking copy…',
  'files.freeSpace': 'Free up space',
  'files.removeServer': 'Remove from server',

  'files.where.deviceAndServer': 'On this device and on the server',
  'files.where.deviceAndCatalog': 'On this device and in the server catalog',
  'files.where.deviceOnly': 'On this device only',
  'files.where.serverOnly': 'On the server only',
  'files.where.catalog': 'In the server catalog',
  'files.where.unavailable': 'File unavailable',

  'files.signInHint': 'Sign in under Settings to keep this book on your server.',
  'files.sessionChanged': 'The session changed. Try freeing up space again.',

  'files.report.added': ({ n }) => `${n} ${Number(n) === 1 ? 'book imported' : 'books imported'}`,
  'files.report.restored': ({ n }) => `${n} ${Number(n) === 1 ? 'file reconnected' : 'files reconnected'}`,
  'files.report.duplicates': ({ n }) => `${n} already in your library`,
  'files.report.failedTitle': 'Some files were not imported',
};
