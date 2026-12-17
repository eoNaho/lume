import type { LocaleDict } from '../../core';

/** Tela Início. */
export const homeEs: LocaleDict = {
  'home.openSettings': 'Abrir ajustes',
  'home.subtitle': '¿Qué leemos hoy?',
  'home.continueReading': 'Seguir leyendo',
  'home.pagesRead': ({ read, total }) => `${read} / ${total} páginas`,
  'home.minutesListened': ({ read, total }) => `${Math.floor(Number(read) / 60) ? `${Math.floor(Number(read) / 60)} h ` : ''}${Number(read) % 60} min de ${Math.floor(Number(total) / 60) ? `${Math.floor(Number(total) / 60)} h ` : ''}${Number(total) % 60} min`,
  'home.continueButton': 'Continuar leyendo',
  'home.listenButton': 'Seguir escuchando',
  'home.seeDetails': ({ title }) => `Ver detalles de ${title}`,
  'home.emptyTitle': 'Tu estantería está vacía',
  'home.noCurrentTitle': 'Ningún libro en curso',
  'home.emptyHint': 'Importa un EPUB, PDF, CBZ o TXT desde la Estantería para empezar a leer.',
  'home.noCurrentHint': 'Abre un libro de la estantería para empezar a leer.',
  'home.openLibrary': 'Abrir la estantería',
  'home.customize': 'Personalizar el Inicio',
  'home.moveDown': ({ title }) => `Bajar ${title}`,
  'home.hide': ({ title }) => `Ocultar ${title}`,
  'home.show': ({ title }) => `Mostrar ${title}`,
  'home.block.progress': 'Meta del día y racha',
  'home.block.queue': 'Cola por leer',
  'home.block.ranking': 'Marcador de la semana',
  'home.wantToRead': 'Quiero leer',
  'home.seeLibrary': 'Ver estantería →',
};
