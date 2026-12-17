import type { Dict } from '../../types';

/** Tela Início. */
export const homePt = {
  'home.openSettings': 'Abrir configurações',
  'home.subtitle': 'O que vamos ler hoje?',
  'home.continueReading': 'Continuar lendo',
  'home.pagesRead': ({ read, total }) => `${read} / ${total} páginas`,
  'home.minutesListened': ({ read, total }) => `${Math.floor(Number(read) / 60) ? `${Math.floor(Number(read) / 60)} h ` : ''}${Number(read) % 60} min de ${Math.floor(Number(total) / 60) ? `${Math.floor(Number(total) / 60)} h ` : ''}${Number(total) % 60} min`,
  'home.continueButton': 'Continuar leitura',
  'home.listenButton': 'Continuar ouvindo',
  'home.seeDetails': ({ title }) => `Ver detalhes de ${title}`,
  'home.emptyTitle': 'Sua estante está vazia',
  'home.noCurrentTitle': 'Nenhum livro em andamento',
  'home.emptyHint': 'Importe um EPUB, PDF, CBZ ou TXT pela Estante para começar a ler.',
  'home.noCurrentHint': 'Abra um livro da estante para começar a ler.',
  'home.openLibrary': 'Abrir a estante',
  'home.customize': 'Personalizar o Início',
  'home.moveDown': ({ title }) => `Descer ${title}`,
  'home.hide': ({ title }) => `Ocultar ${title}`,
  'home.show': ({ title }) => `Mostrar ${title}`,
  'home.block.progress': 'Meta do dia e sequência',
  'home.block.queue': 'Fila quero ler',
  'home.block.ranking': 'Placar da semana',
  'home.wantToRead': 'Quero ler',
  'home.seeLibrary': 'Ver estante →',
} satisfies Dict;
