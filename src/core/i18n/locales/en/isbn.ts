import type { LocaleDict } from '../../core';

/** Adicionar por ISBN. */
export const isbnEn: LocaleDict = {
  'isbn.add': 'Add book by ISBN',
  'isbn.title': 'Add by ISBN',

  'isbn.invalidCode': "This code isn't a valid ISBN. Point at the book's barcode or type the ISBN.",
  'isbn.unavailable': 'Open Library is unavailable. Try again.',
  'isbn.lookupFailed': "Couldn't look up the ISBN. Check your connection and try again.",
  'isbn.notFound': "Couldn't find this ISBN on Open Library. Check the number and try again.",

  'isbn.cameraPermission': 'You can allow the camera in your device settings or type the ISBN.',
  'isbn.cameraOpenFailed': "Couldn't open the camera. You can still type the ISBN.",
  'isbn.cameraStartFailed': "Couldn't start the camera. Type the ISBN or try again.",
  'isbn.frameHint': 'Frame the barcode on the back of the book.',
  'isbn.torchOn': 'Turn on flashlight',
  'isbn.torchOff': 'Turn off flashlight',
  'isbn.closeCamera': 'Close camera',
  'isbn.scan': 'Scan barcode',
  'isbn.openSettings': 'Open device settings',

  'isbn.isbnLabel': 'Book ISBN',
  'isbn.isbnPlaceholder': 'Type the ISBN',
  'isbn.search': 'Look up ISBN',
  'isbn.looking': 'Looking up…',
  'isbn.privacyHint': 'Lume sends the ISBN to Open Library to fetch the book details.',

  'isbn.duplicate': 'This book is already in your library.',
  'isbn.openBook': 'Open book',
  'isbn.addHint': 'Add it to your library and attach the file from the book details whenever you like.',
  'isbn.addToLibrary': 'Add to library',
  'isbn.saveFailed': "Couldn't save the book. Try again.",
};
