import type { LocaleDict } from '../../core';

/** Dados online (Open Library). */
export const metadataEs: LocaleDict = {
  'metadata.search': 'Buscar datos en línea',
  'metadata.searching': 'Buscando…',
  'metadata.notFound': 'No encontré este libro en Open Library',
  'metadata.filled': ({ fields }) => `Completado: ${fields}`,
  'metadata.alreadyComplete': 'Este libro ya tiene todo lo que trajo Open Library',
  'metadata.searchFailed': 'No se pudo buscar',
  'metadata.checkConnection': 'Revisa la conexión e inténtalo de nuevo.',
  'metadata.badStatus': ({ status }) => `Open Library respondió ${status}.`,

  'metadata.settingsTitle': 'Datos en línea',
  'metadata.settingsLabel': 'Buscar datos del libro en Open Library',
  'metadata.settingsHint': 'Muestra un botón en la pantalla del libro. Al tocarlo, el título y el autor se envían a Open Library para traer páginas, género y portada. No se envía nada sin el toque.',
};
