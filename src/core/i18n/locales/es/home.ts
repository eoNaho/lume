import type { LocaleDict } from '../../core';

/** Tela Início. */
export const homeEs: LocaleDict = {
  'home.openSettings': 'Abrir ajustes',
  'home.subtitle': '¿Qué leemos hoy?',
  'home.continueReading': 'Seguir leyendo',
  'home.pagesRead': ({ read, total }) => `${read} / ${total} páginas`,
  'home.continueButton': 'Continuar leyendo',
  'home.seeDetails': ({ title }) => `Ver detalles de ${title}`,
  'home.emptyTitle': 'Tu estantería está vacía',
  'home.noCurrentTitle': 'Ningún libro en curso',
  'home.emptyHint': 'Importa un EPUB, PDF, CBZ o TXT desde la Estantería para empezar a leer.',
  'home.noCurrentHint': 'Abre un libro de la estantería para empezar a leer.',
  'home.openLibrary': 'Abrir la estantería',
  'home.wantToRead': 'Quiero leer',
  'home.seeLibrary': 'Ver estantería →',
};
