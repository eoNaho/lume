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
  'bookDetail.listen': 'Escuchar',
  'bookDetail.continueListening': 'Seguir escuchando',
  'bookDetail.listenAgain': 'Escuchar otra vez',
  'bookDetail.removeFavorite': 'Quitar de favoritos',
  'bookDetail.addFavorite': 'Añadir a favoritos',
  'bookDetail.pages': 'Páginas',
  'bookDetail.narratedBy': 'Narrado por {name}',
  'bookDetail.duration': 'Duración',
  'bookDetail.durationValue': ({ n }) => `${Math.floor(Number(n) / 60) ? `${Math.floor(Number(n) / 60)} h ` : ''}${Number(n) % 60} min`,
  'bookDetail.status': 'Estado',
  'bookDetail.rating': 'Nota',
  'bookDetail.about': 'Sobre el libro',
  'bookDetail.progress': 'Progreso',
  'bookDetail.pagesOf': ({ read, total }) => `p. ${read} de ${total}`,
  'bookDetail.minutesOf': ({ read, total }) => `${Math.floor(Number(read) / 60) ? `${Math.floor(Number(read) / 60)} h ` : ''}${Number(read) % 60} min de ${Math.floor(Number(total) / 60) ? `${Math.floor(Number(total) / 60)} h ` : ''}${Number(total) % 60} min`,
  'bookDetail.notes': 'Ver mis notas de este libro',
};
