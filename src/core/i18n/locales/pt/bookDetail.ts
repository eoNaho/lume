import type { Dict } from '../../types';

/** Detalhes do livro. */
export const bookDetailPt = {
  'bookDetail.status.unread': 'Quero ler',
  'bookDetail.status.reading': 'Lendo',
  'bookDetail.status.finished': 'Lido',
  'bookDetail.missing': 'Este livro não está mais na biblioteca.',
  'bookDetail.readAgain': 'Ler de novo',
  'bookDetail.continueReading': 'Continuar leitura',
  'bookDetail.start': 'Começar a ler',
  'bookDetail.listen': 'Ouvir',
  'bookDetail.continueListening': 'Continuar ouvindo',
  'bookDetail.listenAgain': 'Ouvir de novo',
  'bookDetail.removeFavorite': 'Remover dos favoritos',
  'bookDetail.addFavorite': 'Adicionar aos favoritos',
  'bookDetail.pages': 'Páginas',
  'bookDetail.narratedBy': 'Narrado por {name}',
  'bookDetail.duration': 'Duração',
  'bookDetail.durationValue': ({ n }) => `${Math.floor(Number(n) / 60) ? `${Math.floor(Number(n) / 60)} h ` : ''}${Number(n) % 60} min`,
  'bookDetail.status': 'Status',
  'bookDetail.rating': 'Nota',
  'bookDetail.about': 'Sobre o livro',
  'bookDetail.progress': 'Progresso',
  'bookDetail.pagesOf': ({ read, total }) => `p. ${read} de ${total}`,
  'bookDetail.minutesOf': ({ read, total }) => `${Math.floor(Number(read) / 60) ? `${Math.floor(Number(read) / 60)} h ` : ''}${Number(read) % 60} min de ${Math.floor(Number(total) / 60) ? `${Math.floor(Number(total) / 60)} h ` : ''}${Number(total) % 60} min`,
  'bookDetail.notes': 'Ver minhas notas deste livro',
} satisfies Dict;
