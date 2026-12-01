import type { Dict } from '../../types';

/** Primeiros passos: importar o primeiro livro, tema e meta. */
export const firstStepsPt = {
  'firstSteps.button': 'Primeiros passos',
  'firstSteps.step': ({ n, total }) => `Passo ${n} de ${total}`,
  'firstSteps.stepTitle.import': 'Importe seu primeiro livro',
  'firstSteps.stepTitle.theme': 'Escolha o tema',
  'firstSteps.stepTitle.goal': 'Defina sua meta diária',

  'firstSteps.import.body': 'Escolha um EPUB, PDF, CBZ ou TXT do aparelho.',
  'firstSteps.import.busy': 'Importando…',
  'firstSteps.import.pick': 'Escolher arquivo',
  'firstSteps.import.later': 'Importar depois',
  'firstSteps.import.error': 'Não consegui importar o arquivo. Tente novamente ou avance para escolher o tema.',

  'firstSteps.theme.amoled': 'AMOLED',
  'firstSteps.theme.light': 'Claro',
  'firstSteps.theme.dark': 'Escuro',
  'firstSteps.theme.system': 'Sistema',
  'firstSteps.continue': 'Continuar',

  'firstSteps.goal.question': 'Quantos minutos você quer ler por dia?',
  'firstSteps.goal.minutes': ({ n }) => `${n} min`,
  'firstSteps.goal.finish': 'Concluir',

  'firstSteps.skip': 'Pular primeiros passos',
  'firstSteps.saveError': 'Não consegui salvar esta etapa. Tente novamente.',
} satisfies Dict;
