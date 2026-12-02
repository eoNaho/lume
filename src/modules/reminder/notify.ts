import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { tNow } from '@/core/i18n';
import { dayKey } from '@/core/date';
import { usePrefs } from '@/core/prefs';
import { docStore } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import { statusOf, type Book, type ReadingSession } from '@/domain/types';
import { planReminders } from './plan';
import { useReminder } from './store';
import { booksSnapshot } from '@/domain/books';

const CHANNEL = 'lume-reminder';
let handlerSet = false;

function ensureHandler() {
  if (handlerSet) return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

/** Pede permissão (se precisar). Devolve se pode notificar. */
export async function ensurePermission(): Promise<boolean> {
  ensureHandler();
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: tNow('reminder.channel'), importance: Notifications.AndroidImportance.DEFAULT });
  }
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: false } })).granted;
}

const OWNER = 'lume:reading-reminders';
const LAST_INACTIVE = 'reminder:inactive-book';

async function replanOnce() {
  const { loaded, enabled, inactiveBooks, weeklySummary, hour, minute } = useReminder.getState();
  if (!loaded) return;
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  for (const notice of existing) {
    if (notice.content.data?.owner === OWNER || notice.content.title === 'Hora de ler') {
      await Notifications.cancelScheduledNotificationAsync(notice.identifier);
    }
  }
  if (!enabled && !inactiveBooks && !weeklySummary) return;
  ensureHandler();
  if (!(await Notifications.getPermissionsAsync()).granted) return;

  const now = new Date();
  const today = dayKey(now);
  const prefs = usePrefs.getState().prefs;
  const sessions = docStore.snapshot<ReadingSession>(COLL.sessions);
  const schedule = (date: Date, title: string, body: string) => Notifications.scheduleNotificationAsync({
    content: { title, body, data: { owner: OWNER } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
  });

  if (enabled) {
    const minutesToday = sessions.filter((s) => s.day === today).reduce((sum, s) => sum + s.minutes, 0);
    for (const date of planReminders({ now, hour, minute, doneToday: minutesToday >= prefs.dailyGoalMin })) {
      await schedule(date, tNow('reminder.notif.title'), tNow('reminder.notif.body', { n: prefs.dailyGoalMin }));
    }
  }

  if (inactiveBooks) {
    const recent = new Map<string, string>();
    for (const { bookId, day, minutes } of sessions) {
      if (minutes > 0 && day <= today && day > (recent.get(bookId) ?? '')) recent.set(bookId, day);
    }
    const books = booksSnapshot().filter((book) => statusOf(book) === 'reading' && recent.has(book.id));
    const selected = books.sort((a, b) => recent.get(b.id)!.localeCompare(recent.get(a.id)!))[0];
    if (selected) {
      const day = recent.get(selected.id)!;
      const alert = new Date(`${day}T12:00:00`);
      alert.setDate(alert.getDate() + 7);
      alert.setHours(hour, minute, 0, 0);
      const key = `${selected.id}:${day}`;
      const saved = await docStore.getMeta(LAST_INACTIVE);
      const priorDate = saved?.startsWith(`${key}|`) ? Number(saved.slice(key.length + 1)) : undefined;
      if (!priorDate || priorDate > +now) {
        if (alert <= now) {
          alert.setTime(+now);
          alert.setHours(hour, minute, 0, 0);
          if (alert <= now) alert.setDate(alert.getDate() + 1);
        }
        await schedule(alert, tNow('reminder.inactive.title'), tNow('reminder.inactive.body', { title: selected.title }));
        await docStore.setMeta(LAST_INACTIVE, `${key}|${+alert}`);
      }
    }
  }

  if (weeklySummary) {
    const sunday = new Date(now);
    sunday.setDate(sunday.getDate() + (7 - sunday.getDay()) % 7);
    sunday.setHours(hour, minute, 0, 0);
    if (sunday <= now) sunday.setDate(sunday.getDate() + 7);
    const monday = new Date(sunday);
    monday.setDate(monday.getDate() - 6);
    const start = dayKey(monday);
    const end = dayKey(sunday);
    const total = sessions.filter((s) => s.day >= start && s.day <= end).reduce((sum, s) => sum + s.minutes, 0);
    const body = start <= today
      ? tNow('reminder.weekly.bodyDone', { total, goal: prefs.weeklyGoalMin })
      : tNow('reminder.weekly.body', { goal: prefs.weeklyGoalMin });
    await schedule(sunday, tNow('reminder.weekly.title'), body);
  }
}

let queue = Promise.resolve();
/** Serializa mudanças de configuração e sessões para que um plano não cancele o outro. */
export function replan() {
  const next = queue.then(replanOnce);
  queue = next.catch(() => {});
  return next;
}
