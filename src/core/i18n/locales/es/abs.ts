import type { Dict } from '../../types';

/** Audiobookshelf: conexão nos Ajustes e importação. */
export const absEs = {
  'abs.intro': 'Importa audiolibros de tu Audiobookshelf. En ABS, crea una clave en Ajustes → Usuarios → Claves de API.',
  'abs.address': 'Dirección de Audiobookshelf',
  'abs.key': 'Clave de API',
  'abs.connect': 'Conectar',
  'abs.connecting': 'Conectando…',
  'abs.connected': ({ n }) => `Conectado. ${n} ${Number(n) === 1 ? 'biblioteca de libros' : 'bibliotecas de libros'}.`,
  'abs.connectedTo': 'Conectado a {url}',
  'abs.open': 'Abrir Audiobookshelf',
  'abs.disconnect': 'Desconectar',
  'abs.notConnected': 'Conecta tu Audiobookshelf en Ajustes.',
  'abs.searchPlaceholder': 'Buscar título, autor o narrador',
  'abs.noLibraries': 'No hay bibliotecas de libros en este Audiobookshelf.',
  'abs.syncAhead': ({ minutes }) => `Audiobookshelf va ${minutes} min adelante.`,
  'abs.syncGo': 'Ir allí',
  'abs.empty': 'Esta biblioteca está vacía.',
  'abs.emptySearch': 'No se encontró nada.',
  'abs.more': 'Cargar más',
  'abs.import': 'Importar',
  'abs.importA11y': 'Importar {title} a tu estante',
  'abs.downloading': 'Descargando · {pct}%',
  'abs.arrived': '{title} está en tu estante',
  'abs.alreadyThere': '{title} ya está en tu estante',
  'abs.failed': 'No se pudo importar',
} satisfies Dict;
