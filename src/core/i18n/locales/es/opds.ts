import type { LocaleDict } from '../../core';

export const opdsEs: LocaleDict = {
  'opds.title': 'Catálogos OPDS',
  'opds.hint': 'Dirección de un catálogo OPDS en tu red (Calibre-Web, Kavita, Standard Ebooks…). La app descarga directo, sin el servidor Lume.',
  'opds.url': 'https://servidor/opds',
  'opds.add': 'Añadir catálogo',
  'opds.remove': 'Quitar',
  'opds.open': 'Abrir catálogos OPDS',
  'opds.wait': 'Espera…',
  'opds.search': 'Buscar en este catálogo',
  'opds.openSection': 'Abrir carpeta',
  'opds.download': 'Descargar a la estantería',
  'opds.imported': ({ n }) => `${n} ${Number(n) === 1 ? 'libro en la estantería' : 'libros en la estantería'}`,
};
