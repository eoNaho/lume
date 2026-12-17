import type { LocaleDict } from '../../core';

/** Diagnóstico da biblioteca. */
export const diagnosticsEs: LocaleDict = {
  'diagnostics.title': 'Diagnóstico de la biblioteca',
  'diagnostics.scan': 'Comprobar archivos',
  'diagnostics.scanFailed': 'No pude comprobar el almacenamiento de este dispositivo.',

  'diagnostics.cleanTitle': '¿Limpiar archivos huérfanos?',
  'diagnostics.cleanBody': 'Los archivos listados sin libro asociado se borrarán de este dispositivo.',
  'diagnostics.clean': 'Limpiar',
  'diagnostics.cleanOrphans': 'Limpiar archivos huérfanos',
  'diagnostics.waitTransfers': 'Espera a que terminen las transferencias.',
  'diagnostics.removed': ({ n }) => `${n} ${Number(n) === 1 ? 'archivo eliminado' : 'archivos eliminados'}.`,
  'diagnostics.removedPartial': ({ n }) => `Eliminé ${n} ${Number(n) === 1 ? 'archivo' : 'archivos'}. No pude completar la limpieza.`,

  'diagnostics.missingTitle': ({ n }) => `Archivos ausentes (${n})`,
  'diagnostics.missingHint': 'Abre los detalles para descargar una copia o adjuntar un archivo.',
  'diagnostics.serverCopies': 'Hay libros con referencia a una copia en el servidor.',
  'diagnostics.duplicatesTitle': ({ n }) => `Posibles duplicados (${n})`,
  'diagnostics.orphansTitle': ({ n }) => `Archivos huérfanos (${n})`,
  'diagnostics.orphanLinks': ({ n }) => `${n} ${Number(n) === 1 ? 'referencia' : 'referencias'} a libros ausentes en las colecciones.`,

  'diagnostics.cacheTitle': 'Caché temporal',
  'diagnostics.cacheSize': ({ size }) => `${size} en copias temporales`,
  'diagnostics.cacheHint': 'Copias de importación, audio de la voz y archivos para compartir. Lo que tiene menos de una hora se queda.',
  'diagnostics.cacheClear': 'Limpiar caché',
  'diagnostics.cacheCleared': ({ size }) => `${size} liberados.`,
  'diagnostics.spaceTitle': 'Espacio en este dispositivo',
  'diagnostics.spaceBooks': ({ size }) => `${size} en libros`,
  'diagnostics.spaceHint': 'Un libro puede aparecer en más de una colección.',
};
