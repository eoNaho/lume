import type { Dict } from '../../types';

/** Fila "quero ler": marcar, retirar e sortear o próximo. */
export const queroLerPt = {
  'queroLer.title': 'Quero ler',
  'queroLer.on': 'Na fila: quero ler',
  'queroLer.add': 'Quero ler',
  'queroLer.a11y.remove': 'Tirar da fila quero ler',
  'queroLer.a11y.add': 'Pôr na fila quero ler',
  'queroLer.a11y.details': ({ title }) => `Ver detalhes de ${title}`,
  'queroLer.more': ({ n }) => `e mais ${n} na fila`,
  'queroLer.shuffle': 'Sortear o próximo',
  'queroLer.findOnServer': 'Buscar no servidor',
} satisfies Dict;
