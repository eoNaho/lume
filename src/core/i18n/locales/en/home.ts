import type { LocaleDict } from '../../core';

/** Tela Início. */
export const homeEn: LocaleDict = {
  'home.openSettings': 'Open settings',
  'home.subtitle': 'What are we reading today?',
  'home.continueReading': 'Continue reading',
  'home.pagesRead': ({ read, total }) => `${read} / ${total} pages`,
  'home.continueButton': 'Keep reading',
  'home.seeDetails': ({ title }) => `See details for ${title}`,
  'home.emptyTitle': 'Your shelf is empty',
  'home.noCurrentTitle': 'No book in progress',
  'home.emptyHint': 'Import an EPUB, PDF, CBZ or TXT from the Library to start reading.',
  'home.noCurrentHint': 'Open a book from your shelf to start reading.',
  'home.openLibrary': 'Open the library',
  'home.wantToRead': 'Want to read',
  'home.seeLibrary': 'See library →',
};
