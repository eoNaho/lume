import type { LocaleDict } from '../../core';

/** Fila "quero ler": marcar, retirar e sortear o próximo. */
export const queroLerEs: LocaleDict = {
  'queroLer.title': 'Quiero leer',
  'queroLer.on': 'En la cola: quiero leer',
  'queroLer.add': 'Quiero leer',
  'queroLer.a11y.remove': 'Quitar de la cola quiero leer',
  'queroLer.a11y.add': 'Poner en la cola quiero leer',
  'queroLer.a11y.details': ({ title }) => `Ver detalles de ${title}`,
  'queroLer.more': ({ n }) => `y ${n} más en la cola`,
  'queroLer.shuffle': 'Sortear el siguiente',
  'queroLer.findOnServer': 'Buscar en el servidor',
};
