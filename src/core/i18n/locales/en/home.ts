import type { LocaleDict } from '../../core';

/** Tela Início. */
export const homeEn: LocaleDict = {
  'home.openSettings': 'Open settings',
  'home.subtitle': 'What are we reading today?',
  'home.continueReading': 'Continue reading',
  'home.pagesRead': ({ read, total }) => `${read} / ${total} pages`,
  'home.minutesListened': ({ read, total }) => `${Math.floor(Number(read) / 60) ? `${Math.floor(Number(read) / 60)} h ` : ''}${Number(read) % 60} min of ${Math.floor(Number(total) / 60) ? `${Math.floor(Number(total) / 60)} h ` : ''}${Number(total) % 60} min`,
  'home.continueButton': 'Keep reading',
  'home.listenButton': 'Keep listening',
  'home.seeDetails': ({ title }) => `See details for ${title}`,
  'home.emptyTitle': 'Your shelf is empty',
  'home.noCurrentTitle': 'No book in progress',
  'home.emptyHint': 'Import an EPUB, PDF, CBZ or TXT from the Library to start reading.',
  'home.noCurrentHint': 'Open a book from your shelf to start reading.',
  'home.openLibrary': 'Open the library',
  'home.customize': 'Customize Home',
  'home.moveDown': ({ title }) => `Move ${title} down`,
  'home.hide': ({ title }) => `Hide ${title}`,
  'home.show': ({ title }) => `Show ${title}`,
  'home.block.progress': 'Daily goal and streak',
  'home.block.queue': 'Want-to-read queue',
  'home.block.ranking': 'Weekly leaderboard',
  'home.wantToRead': 'Want to read',
  'home.seeLibrary': 'See library →',
};
