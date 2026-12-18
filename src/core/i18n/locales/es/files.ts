import type { LocaleDict } from '../../core';

/** Importação e arquivos do livro. */
export const filesEs: LocaleDict = {
  'files.import': 'Importar libros',
  'files.duplicates.title': ({ n }) => `${n} ya ${Number(n) === 1 ? 'está' : 'están'} en la estantería`,
  'files.duplicates.body': 'Los repetidos se omitirán. ¿Importar solo los nuevos?',
  'files.duplicates.continue': 'Importar los nuevos',
  'files.importing': 'Importando libros',
  'files.importingProgress': ({ done, total }) => `Importando ${done} de ${total}`,
  'files.importFailed': 'No se pudo importar',

  'files.attach': 'Adjuntar archivo',
  'files.searchSources': 'Buscar en las fuentes',
  'files.attaching': 'Adjuntando…',
  'files.upload': 'Enviar al servidor',
  'files.incomplete': 'Descarga incompleta. Inténtalo de nuevo.',
  'files.changed': 'El libro, el archivo o la sesión cambió. Revisa los datos e inténtalo de nuevo.',
  'files.stalled': 'La descarga lleva un minuto sin recibir datos. Inténtalo de nuevo.',
  'files.download': 'Descargar a este dispositivo',
  'files.downloadCatalog': 'Descargar del catálogo',
  'files.checkingCopy': 'Comprobando copia…',
  'files.freeSpace': 'Liberar espacio',
  'files.removeServer': 'Quitar del servidor',

  'files.where.deviceAndServer': 'En este dispositivo y en el servidor',
  'files.where.deviceAndCatalog': 'En este dispositivo y en el catálogo del servidor',
  'files.where.deviceOnly': 'Solo en este dispositivo',
  'files.where.serverOnly': 'Solo en el servidor',
  'files.where.catalog': 'En el catálogo del servidor',
  'files.where.unavailable': 'Archivo no disponible',

  'files.signInHint': 'Inicia sesión en Ajustes para guardar este libro en tu servidor.',
  'files.sessionChanged': 'La sesión cambió. Intenta liberar espacio de nuevo.',

  'files.report.added': ({ n }) => `${n} ${Number(n) === 1 ? 'libro importado' : 'libros importados'}`,
  'files.report.restored': ({ n }) => `${n} ${Number(n) === 1 ? 'archivo reconectado' : 'archivos reconectados'}`,
  'files.report.duplicates': ({ n }) => `${n} ${Number(n) === 1 ? 'ya estaba en tu estantería' : 'ya estaban en tu estantería'}`,
  'files.report.failedTitle': 'Algunos archivos no se importaron',
};
