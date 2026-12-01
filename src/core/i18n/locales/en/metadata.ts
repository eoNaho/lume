import type { LocaleDict } from '../../core';

/** Dados online (Open Library). */
export const metadataEn: LocaleDict = {
  'metadata.search': 'Fetch online data',
  'metadata.searching': 'Fetching…',
  'metadata.notFound': "Couldn't find this book on Open Library",
  'metadata.filled': ({ fields }) => `Filled in: ${fields}`,
  'metadata.alreadyComplete': 'This book already has everything Open Library had',
  'metadata.searchFailed': "Couldn't fetch",
  'metadata.checkConnection': 'Check your connection and try again.',
  'metadata.badStatus': ({ status }) => `Open Library answered ${status}.`,

  'metadata.settingsTitle': 'Online data',
  'metadata.settingsLabel': 'Fetch book data from Open Library',
  'metadata.settingsHint': 'Shows a button on the book screen. When you tap it, the title and author are sent to Open Library to bring pages, genre and cover. Nothing is sent without a tap.',
};
