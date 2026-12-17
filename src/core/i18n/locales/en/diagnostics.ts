import type { LocaleDict } from '../../core';

/** Diagnóstico da biblioteca. */
export const diagnosticsEn: LocaleDict = {
  'diagnostics.title': 'Library diagnostics',
  'diagnostics.scan': 'Check files',
  'diagnostics.scanFailed': "Couldn't check this device's storage.",

  'diagnostics.cleanTitle': 'Clean up orphan files?',
  'diagnostics.cleanBody': 'The listed files with no matching book will be deleted from this device.',
  'diagnostics.clean': 'Clean up',
  'diagnostics.cleanOrphans': 'Clean up orphan files',
  'diagnostics.waitTransfers': 'Wait for the transfers to finish.',
  'diagnostics.removed': ({ n }) => `${n} ${Number(n) === 1 ? 'file removed' : 'files removed'}.`,
  'diagnostics.removedPartial': ({ n }) => `Removed ${n} ${Number(n) === 1 ? 'file' : 'files'}. Couldn't finish the cleanup.`,

  'diagnostics.missingTitle': ({ n }) => `Missing files (${n})`,
  'diagnostics.missingHint': 'Open the details to download a copy or attach a file.',
  'diagnostics.serverCopies': 'Some books reference a copy on the server.',
  'diagnostics.duplicatesTitle': ({ n }) => `Possible duplicates (${n})`,
  'diagnostics.orphansTitle': ({ n }) => `Orphan files (${n})`,
  'diagnostics.orphanLinks': ({ n }) => `${n} ${Number(n) === 1 ? 'reference' : 'references'} to missing books in collections.`,

  'diagnostics.cacheTitle': 'Temporary cache',
  'diagnostics.cacheSize': ({ size }) => `${size} in temporary copies`,
  'diagnostics.cacheHint': 'Import copies, speech audio and share files. Anything under an hour old stays.',
  'diagnostics.cacheClear': 'Clear cache',
  'diagnostics.cacheCleared': ({ size }) => `${size} freed.`,
  'diagnostics.spaceTitle': 'Space on this device',
  'diagnostics.spaceBooks': ({ size }) => `${size} in books`,
  'diagnostics.spaceHint': 'A book can appear in more than one collection.',
};
