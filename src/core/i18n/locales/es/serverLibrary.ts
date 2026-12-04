import type { LocaleDict } from '../../core';

/** Catálogo compartilhado e fontes. */
export const serverLibraryEs: LocaleDict = {
  'serverLibrary.open': 'Descargar libros del servidor',
  'serverLibrary.alsoIn': 'también en {sources}',
  'serverLibrary.arrivedTitle': 'Libro en tu estante',
  'serverLibrary.arrived': '{title} llegó a tu estante.',
  'serverLibrary.title': 'Descargar libros',

  'serverLibrary.tab.catalog': 'Catálogo',
  'serverLibrary.tab.sources': 'Fuentes',

  'serverLibrary.search.catalogPlaceholder': 'Título, autor o fragmento en el catálogo',
  'serverLibrary.search.sourcesPlaceholder': 'Título o autor en las fuentes',
  'serverLibrary.search.catalogLabel': 'Buscar en el catálogo del servidor',
  'serverLibrary.search.sourcesLabel': 'Buscar en las fuentes de libros',
  'serverLibrary.search.clear': 'Limpiar búsqueda',

  'serverLibrary.sources.all': 'Todas las fuentes',
  'serverLibrary.sources.allLabel': 'Buscar en todas las fuentes',
  'serverLibrary.sources.label': ({ name }) => `Fuente ${name}`,
  'serverLibrary.sources.allHint': 'La búsqueda consulta todas las fuentes habilitadas e indica de cuál vino cada libro.',
  'serverLibrary.sources.adminOnly': 'En este servidor solo los administradores traen libros de las fuentes. Aún puedes descargar lo que ya está en el catálogo.',

  'serverLibrary.filters.toggle': ({ n }) => (Number(n) ? `Filtros · ${n}` : 'Filtros'),
  'serverLibrary.filters.hide': 'Ocultar filtros',
  'serverLibrary.filters.clear': 'Limpiar',
  'serverLibrary.filters.language': 'Idioma',
  'serverLibrary.filters.all': 'Todos',
  'serverLibrary.filters.format': 'Formato',
  'serverLibrary.filters.fromYear': 'Año inicial',
  'serverLibrary.filters.fromYearPlaceholder': 'Ej.: 1900',
  'serverLibrary.filters.toYear': 'Año final',
  'serverLibrary.filters.toYearPlaceholder': 'Ej.: 2025',
  'serverLibrary.filters.missingHint': 'Los libros sin idioma o año informado por la fuente siguen en la lista.',
  'serverLibrary.filters.yearOrder': 'El año inicial debe ser menor o igual que el año final.',

  'serverLibrary.lang.pt': 'Portugués',
  'serverLibrary.lang.en': 'Inglés',
  'serverLibrary.lang.es': 'Español',
  'serverLibrary.lang.fr': 'Francés',
  'serverLibrary.lang.de': 'Alemán',
  'serverLibrary.lang.it': 'Italiano',

  'serverLibrary.queue': ({ n }) => `${n} ${Number(n) === 1 ? 'descarga en curso o en cola' : 'descargas en curso o en cola'}. Dos libros se descargan a la vez.`,

  'serverLibrary.step.queued': 'En cola',
  'serverLibrary.step.querying': 'Consultando la fuente',
  'serverLibrary.step.preparing': 'Preparando la descarga',
  'serverLibrary.step.downloading': 'Descargando al dispositivo',
  'serverLibrary.step.saving': 'Guardando en la estantería',

  'serverLibrary.failImport': 'No se pudo importar al servidor',
  'serverLibrary.failDownload': 'No se pudo descargar al dispositivo',
  'serverLibrary.retry': 'Intentar de nuevo',
  'serverLibrary.loadMore': 'Cargar más',

  'serverLibrary.download': 'Descargar',
  'serverLibrary.adminOnly': 'Solo admin',
  'serverLibrary.noPublicDownload': 'Sin descarga pública',
  'serverLibrary.inLibrary': ({ title }) => `"${title}" está en tu estantería`,
  'serverLibrary.published': ({ title }) => `"${title}" está en el catálogo del servidor`,

  'serverLibrary.a11y.cancelDownload': ({ title }) => `Cancelar la descarga de ${title}`,
  'serverLibrary.a11y.openBook': ({ title }) => `Abrir ${title}`,
  'serverLibrary.a11y.downloadBook': ({ title }) => `Descargar ${title}`,
  'serverLibrary.a11y.catalogOptions': ({ title }) => `Opciones de ${title} en el catálogo`,

  'serverLibrary.removeConfirmTitle': ({ title }) => `¿Quitar "${title}" del catálogo?`,
  'serverLibrary.removeConfirmBody': 'Desaparece para todas las personas del servidor. Quien ya lo descargó conserva su propia copia.',
  'serverLibrary.removeFailed': 'No se pudo quitar',

  'serverLibrary.publish': 'Publicar en el catálogo del servidor',
  'serverLibrary.publishing': 'Publicando…',
  'serverLibrary.publishConfirmTitle': '¿Publicar en el catálogo?',
  'serverLibrary.publishConfirmBody': 'Todas las personas de este servidor podrán descargar este libro. Publica solo lo que puedas compartir.',
  'serverLibrary.publishAction': 'Publicar',
  'serverLibrary.publishFailed': 'No se pudo publicar',

  'serverLibrary.signIn': 'Inicia sesión en Ajustes para ver el catálogo de tu servidor y descargar libros.',
  'serverLibrary.openSettings': 'Abrir Ajustes',

  'serverLibrary.empty.search': 'Nada en el catálogo con esa búsqueda.',
  'serverLibrary.empty.catalog': 'El catálogo del servidor aún está vacío. Trae libros desde la pestaña Fuentes o publica un libro tuyo desde su pantalla.',
  'serverLibrary.empty.goSources': 'Buscar en las fuentes',
  'serverLibrary.empty.noSources': 'No se habilitó ninguna fuente en este servidor.',
  'serverLibrary.empty.prompt': 'Busca un título o autor en esta fuente.',
  'serverLibrary.empty.minChars': 'Escribe al menos 2 caracteres para buscar.',
  'serverLibrary.empty.noDownloads': 'Nada con descarga pública en esta página. Desactiva «Ocultar libros sin descarga» en Ajustes para ver el resto.',
  'serverLibrary.empty.openLibrary': 'No se encontró ninguna obra correspondiente en esta página.',
  'serverLibrary.empty.page': 'Ningún resultado en esta página.',

  'serverLibrary.formatChoice': 'Elegir formato',

  'serverLibrary.settings.title': 'Catálogo y fuentes',
  'serverLibrary.settings.hide': 'Ocultar libros sin descarga',
  'serverLibrary.settings.hideHint': 'En la búsqueda de las fuentes, oculta las obras que la fuente encontró pero no tienen archivo público. El catálogo del servidor sigue completo.',
};
