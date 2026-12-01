import type { LocaleDict } from '../../core';

/** Lembrete diário: ajustes e texto das notificações. */
export const reminderEn: LocaleDict = {
  'reminder.section': 'Daily reminder',
  'reminder.notify': 'Remind me to read',
  'reminder.notifyHint': 'It goes away once you hit the day’s goal.',
  'reminder.earlier': 'Move 15 minutes earlier',
  'reminder.later': 'Move 15 minutes later',
  'reminder.inactive': 'Book untouched for 7 days',
  'reminder.weekly': 'Weekly goal recap on Sunday',
  'reminder.denied': 'Notification permission is blocked. Allow it in the device settings.',
  'reminder.channel': 'Reading reminder',

  'reminder.notif.title': 'Time to read',
  'reminder.notif.body': ({ n }) => `Your goal today is ${n} min. How about opening the book?`,
  'reminder.inactive.title': 'How about picking this up again?',
  'reminder.inactive.body': ({ title }) => `You have gone at least 7 days without reading “${title}”.`,
  'reminder.weekly.title': 'Weekly goal recap',
  'reminder.weekly.bodyDone': ({ total, goal }) => `You logged ${total} of ${goal} min this week. Open Lume to see your progress.`,
  'reminder.weekly.body': ({ goal }) => `Your weekly goal is ${goal} min. Open Lume to see your progress.`,
};
