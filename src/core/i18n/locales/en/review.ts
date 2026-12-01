import type { LocaleDict } from '../../core';

/** Resenha do livro. */
export const reviewEn: LocaleDict = {
  'review.title': 'My review',
  'review.empty': 'What did you think of this book? Only you see it.',
  'review.edit': 'Edit review',
  'review.write': 'Write review',
  'review.sheetTitle': 'Review',
  'review.placeholder': 'Write down what stayed with you from this book…',
  'review.inputA11y': 'Review text',
  'review.counter': ({ n, max }) => `${n}/${max}`,
};
