import type { Dict } from '../../types';

/** Resenha do livro. */
export const reviewPt = {
  'review.title': 'Minha resenha',
  'review.empty': 'O que você achou deste livro? Só você vê.',
  'review.edit': 'Editar resenha',
  'review.write': 'Escrever resenha',
  'review.sheetTitle': 'Resenha',
  'review.placeholder': 'Escreva o que ficou deste livro…',
  'review.inputA11y': 'Texto da resenha',
  'review.counter': ({ n, max }) => `${n}/${max}`,
} satisfies Dict;
