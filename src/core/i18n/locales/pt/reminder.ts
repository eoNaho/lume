import type { Dict } from '../../types';

/** Lembrete diário: ajustes e texto das notificações. */
export const reminderPt = {
  'reminder.section': 'Lembrete diário',
  'reminder.notify': 'Avisar para ler',
  'reminder.notifyHint': 'Some quando você já bateu a meta do dia.',
  'reminder.earlier': 'Adiantar 15 minutos',
  'reminder.later': 'Atrasar 15 minutos',
  'reminder.inactive': 'Livro parado há 7 dias',
  'reminder.weekly': 'Fechamento da meta no domingo',
  'reminder.denied': 'A permissão de notificações está bloqueada. Libere nas configurações do aparelho.',
  'reminder.channel': 'Lembrete de leitura',

  'reminder.notif.title': 'Hora de ler',
  'reminder.notif.body': ({ n }) => `Sua meta de hoje é de ${n} min. Que tal abrir o livro?`,
  'reminder.inactive.title': 'Que tal retomar a leitura?',
  'reminder.inactive.body': ({ title }) => `Você está há pelo menos 7 dias sem ler “${title}”.`,
  'reminder.weekly.title': 'Fechamento da meta semanal',
  'reminder.weekly.bodyDone': ({ total, goal }) => `Você registrou ${total} de ${goal} min nesta semana. Abra o Lume para ver seu progresso.`,
  'reminder.weekly.body': ({ goal }) => `Sua meta semanal é de ${goal} min. Abra o Lume para ver seu progresso.`,
} satisfies Dict;
