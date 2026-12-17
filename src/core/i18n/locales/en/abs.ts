import type { Dict } from '../../types';

/** Audiobookshelf: conexão nos Ajustes e importação. */
export const absEn = {
  'abs.intro': 'Import audiobooks from your Audiobookshelf. In ABS, create a key under Settings → Users → API Keys.',
  'abs.address': 'Audiobookshelf address',
  'abs.key': 'API key',
  'abs.connect': 'Connect',
  'abs.connecting': 'Connecting…',
  'abs.connected': ({ n }) => `Connected. ${n} ${Number(n) === 1 ? 'book library' : 'book libraries'}.`,
  'abs.connectedTo': 'Connected to {url}',
  'abs.open': 'Open Audiobookshelf',
  'abs.disconnect': 'Disconnect',
  'abs.notConnected': 'Connect your Audiobookshelf in Settings.',
  'abs.searchPlaceholder': 'Search title, author or narrator',
  'abs.noLibraries': 'No book libraries on this Audiobookshelf.',
  'abs.syncAhead': ({ minutes }) => `Audiobookshelf is ${minutes} min ahead.`,
  'abs.syncGo': 'Go there',
  'abs.empty': 'This library is empty.',
  'abs.emptySearch': 'Nothing found.',
  'abs.more': 'Load more',
  'abs.import': 'Import',
  'abs.importA11y': 'Import {title} to your shelf',
  'abs.downloading': 'Downloading · {pct}%',
  'abs.arrived': '{title} is on your shelf',
  'abs.alreadyThere': '{title} is already on your shelf',
  'abs.failed': 'Could not import',
} satisfies Dict;
