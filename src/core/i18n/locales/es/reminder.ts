import type { LocaleDict } from '../../core';

/** Lembrete diário: ajustes e texto das notificações. */
export const reminderEs: LocaleDict = {
  'reminder.section': 'Recordatorio diario',
  'reminder.notify': 'Avisar para leer',
  'reminder.notifyHint': 'Desaparece cuando ya alcanzaste la meta del día.',
  'reminder.earlier': 'Adelantar 15 minutos',
  'reminder.later': 'Atrasar 15 minutos',
  'reminder.inactive': 'Libro parado desde hace 7 días',
  'reminder.weekly': 'Cierre de la meta del domingo',
  'reminder.denied': 'El permiso de notificaciones está bloqueado. Actívalo en los ajustes del dispositivo.',
  'reminder.channel': 'Recordatorio de lectura',

  'reminder.notif.title': 'Hora de leer',
  'reminder.notif.body': ({ n }) => `Tu meta de hoy es de ${n} min. ¿Qué tal abrir el libro?`,
  'reminder.inactive.title': '¿Qué tal retomar la lectura?',
  'reminder.inactive.body': ({ title }) => `Llevas al menos 7 días sin leer “${title}”.`,
  'reminder.weekly.title': 'Cierre de la meta semanal',
  'reminder.weekly.bodyDone': ({ total, goal }) => `Registraste ${total} de ${goal} min esta semana. Abre Lume para ver tu progreso.`,
  'reminder.weekly.body': ({ goal }) => `Tu meta semanal es de ${goal} min. Abre Lume para ver tu progreso.`,
};
