import type { LocaleDict } from '../../core';

/** Detalhes do livro. */
export const bookDetailEs: LocaleDict = {
  'bookDetail.status.unread': 'Quiero leer',
  'bookDetail.status.reading': 'Leyendo',
  'bookDetail.status.finished': 'Leído',
  'bookDetail.missing': 'Este libro ya no está en tu biblioteca.',
  'bookDetail.readAgain': 'Leer otra vez',
  'bookDetail.continueReading': 'Continuar leyendo',
  'bookDetail.start': 'Empezar a leer',
  'bookDetail.removeFavorite': 'Quitar de favoritos',
  'bookDetail.addFavorite': 'Añadir a favoritos',
  'bookDetail.pages': 'Páginas',
  'bookDetail.status': 'Estado',
  'bookDetail.rating': 'Nota',
  'bookDetail.about': 'Sobre el libro',
  'bookDetail.progress': 'Progreso',
  'bookDetail.pagesOf': ({ read, total }) => `p. ${read} de ${total}`,
  'bookDetail.notes': 'Ver mis notas de este libro',
};
