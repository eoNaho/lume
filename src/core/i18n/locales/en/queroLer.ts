import type { LocaleDict } from '../../core';

/** Fila "quero ler": marcar, retirar e sortear o próximo. */
export const queroLerEn: LocaleDict = {
  'queroLer.title': 'Want to read',
  'queroLer.on': 'Queued: want to read',
  'queroLer.add': 'Want to read',
  'queroLer.a11y.remove': 'Remove from the want-to-read queue',
  'queroLer.a11y.add': 'Add to the want-to-read queue',
  'queroLer.a11y.details': ({ title }) => `See details of ${title}`,
  'queroLer.more': ({ n }) => `and ${n} more in the queue`,
  'queroLer.shuffle': 'Pick the next one',
  'queroLer.findOnServer': 'Find on server',
};
