import type { LocaleDict } from '../../core';

/** Primeiros passos: importar o primeiro livro, tema e meta. */
export const firstStepsEs: LocaleDict = {
  'firstSteps.button': 'Primeros pasos',
  'firstSteps.step': ({ n, total }) => `Paso ${n} de ${total}`,
  'firstSteps.stepTitle.import': 'Importa tu primer libro',
  'firstSteps.stepTitle.theme': 'Elige el tema',
  'firstSteps.stepTitle.goal': 'Define tu meta diaria',

  'firstSteps.import.body': 'Elige un EPUB, PDF, CBZ o TXT del dispositivo.',
  'firstSteps.import.busy': 'Importando…',
  'firstSteps.import.pick': 'Elegir archivo',
  'firstSteps.import.later': 'Importar después',
  'firstSteps.import.error': 'No pude importar el archivo. Inténtalo de nuevo o avanza para elegir el tema.',

  'firstSteps.theme.amoled': 'AMOLED',
  'firstSteps.theme.light': 'Claro',
  'firstSteps.theme.dark': 'Oscuro',
  'firstSteps.theme.system': 'Sistema',
  'firstSteps.continue': 'Continuar',

  'firstSteps.goal.question': '¿Cuántos minutos quieres leer al día?',
  'firstSteps.goal.minutes': ({ n }) => `${n} min`,
  'firstSteps.goal.finish': 'Finalizar',

  'firstSteps.skip': 'Saltar primeros pasos',
  'firstSteps.saveError': 'No pude guardar este paso. Inténtalo de nuevo.',
};
