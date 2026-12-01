import type { LocaleDict } from '../../core';

/** Resenha do livro. */
export const reviewEs: LocaleDict = {
  'review.title': 'Mi reseña',
  'review.empty': '¿Qué te pareció este libro? Solo lo ves tú.',
  'review.edit': 'Editar reseña',
  'review.write': 'Escribir reseña',
  'review.sheetTitle': 'Reseña',
  'review.placeholder': 'Escribe lo que te dejó este libro…',
  'review.inputA11y': 'Texto de la reseña',
  'review.counter': ({ n, max }) => `${n}/${max}`,
};
