import type { Dict } from '../../types';

export const organizerPt = {
  'organizer.title': 'Organizar biblioteca',
  'organizer.subtitle': ({ n }) => `${n} livros na sua estante`,
  'organizer.open': 'Organizar',
  'organizer.books.title': 'Livros',
  'organizer.books.hint': 'Selecione vários livros para editar informações, adicionar a coleções ou remover.',
  'organizer.books.action': 'Selecionar e editar livros',
  'organizer.collections.title': 'Coleções',
  'organizer.collections.hint': 'Crie listas próprias ou explore grupos automáticos por gênero, autor, série e mais.',
  'organizer.collections.action': 'Criar e organizar coleções',
  'organizer.duplicates.title': ({ n }) => `Revisar possíveis duplicados · ${n}`,
  'organizer.duplicates.hint': 'Confira ISBNs repetidos e outros problemas antes de apagar qualquer livro.',
  'organizer.diagnostics': 'Ver diagnóstico completo',
  'organizer.reason.isbn': 'Mesmo ISBN',
  'organizer.reason.file': 'Mesmo nome e tamanho de arquivo, quando disponível',
  'organizer.reason.title': 'Mesmo título e autor; pode ser outra edição',
  'organizer.reviewBook': 'Ver este livro',
  'organizer.bookInfo': ({ pages, read }) => `${pages} páginas · ${read} lidas`,
} satisfies Dict;
