import type { LocaleDict } from '../../core';

/** Primeiros passos: importar o primeiro livro, tema e meta. */
export const firstStepsEn: LocaleDict = {
  'firstSteps.button': 'First steps',
  'firstSteps.step': ({ n, total }) => `Step ${n} of ${total}`,
  'firstSteps.stepTitle.import': 'Import your first book',
  'firstSteps.stepTitle.theme': 'Choose the theme',
  'firstSteps.stepTitle.goal': 'Set your daily goal',

  'firstSteps.import.body': 'Pick an EPUB, PDF, CBZ or TXT from your device.',
  'firstSteps.import.busy': 'Importing…',
  'firstSteps.import.pick': 'Choose file',
  'firstSteps.import.later': 'Import later',
  'firstSteps.import.error': 'Could not import the file. Try again or move on to choose the theme.',

  'firstSteps.theme.amoled': 'AMOLED',
  'firstSteps.theme.light': 'Light',
  'firstSteps.theme.dark': 'Dark',
  'firstSteps.theme.system': 'System',
  'firstSteps.continue': 'Continue',

  'firstSteps.goal.question': 'How many minutes do you want to read per day?',
  'firstSteps.goal.minutes': ({ n }) => `${n} min`,
  'firstSteps.goal.finish': 'Finish',

  'firstSteps.skip': 'Skip first steps',
  'firstSteps.saveError': 'Could not save this step. Try again.',
};
