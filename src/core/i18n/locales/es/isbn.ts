import type { LocaleDict } from '../../core';

/** Adicionar por ISBN. */
export const isbnEs: LocaleDict = {
  'isbn.add': 'Añadir libro por ISBN',
  'isbn.title': 'Añadir por ISBN',

  'isbn.invalidCode': 'Este código no es un ISBN válido. Apunta al código del libro o escribe el ISBN.',
  'isbn.unavailable': 'Open Library no está disponible. Inténtalo de nuevo.',
  'isbn.lookupFailed': 'No pude consultar el ISBN. Revisa la conexión e inténtalo de nuevo.',
  'isbn.notFound': 'No encontré este ISBN en Open Library. Revisa el número e inténtalo de nuevo.',

  'isbn.cameraPermission': 'Puedes permitir la cámara en los ajustes del dispositivo o escribir el ISBN.',
  'isbn.cameraOpenFailed': 'No pude abrir la cámara. Aún puedes escribir el ISBN.',
  'isbn.cameraStartFailed': 'No pude iniciar la cámara. Escribe el ISBN o inténtalo de nuevo.',
  'isbn.frameHint': 'Encuadra el código de barras en la contraportada del libro.',
  'isbn.torchOn': 'Encender linterna',
  'isbn.torchOff': 'Apagar linterna',
  'isbn.closeCamera': 'Cerrar cámara',
  'isbn.scan': 'Leer código de barras',
  'isbn.openSettings': 'Abrir ajustes del dispositivo',

  'isbn.isbnLabel': 'ISBN del libro',
  'isbn.isbnPlaceholder': 'Escribe el ISBN',
  'isbn.search': 'Buscar ISBN',
  'isbn.looking': 'Consultando…',
  'isbn.privacyHint': 'Lume envía el ISBN a Open Library para buscar los datos del libro.',

  'isbn.duplicate': 'Este libro ya está en tu estantería.',
  'isbn.openBook': 'Abrir libro',
  'isbn.addHint': 'Añádelo a tu estantería y adjunta el archivo en los detalles del libro cuando quieras.',
  'isbn.addToLibrary': 'Añadir a la estantería',
  'isbn.saveFailed': 'No pude guardar el libro. Inténtalo de nuevo.',
};
