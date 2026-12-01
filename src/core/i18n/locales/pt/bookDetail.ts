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
  'bookDetail.removeFavorite': 'Remover dos favoritos',
  'bookDetail.addFavorite': 'Adicionar aos favoritos',
  'bookDetail.pages': 'Páginas',
  'bookDetail.status': 'Status',
  'bookDetail.rating': 'Nota',
  'bookDetail.about': 'Sobre o livro',
  'bookDetail.progress': 'Progresso',
  'bookDetail.pagesOf': ({ read, total }) => `p. ${read} de ${total}`,
  'bookDetail.notes': 'Ver minhas notas deste livro',
} satisfies Dict;
