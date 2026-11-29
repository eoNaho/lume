import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { dayKey } from '@/core/date';
import { usePrefs } from '@/core/prefs';
import { docStore } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import type { ReadingSession } from '@/domain/types';
import { planReminders } from './plan';
import { useReminder } from './store';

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
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Lembrete de leitura', importance: Notifications.AndroidImportance.DEFAULT });
  }
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: false } })).granted;
}

const minutesToday = () => {
  const today = dayKey();
  return docStore.snapshot<ReadingSession>(COLL.sessions).filter((s) => s.day === today).reduce((a, s) => a + s.minutes, 0);
};

/** Refaz a fila de avisos dos próximos 7 dias. Seguro de chamar quantas vezes quiser. */
export async function replan() {
  ensureHandler();
  const { enabled, hour, minute } = useReminder.getState();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!enabled) return;
  if (!(await Notifications.getPermissionsAsync()).granted) return;

  const goal = usePrefs.getState().prefs.dailyGoalMin;
  const when = planReminders({ now: new Date(), hour, minute, doneToday: minutesToday() >= goal });
  for (const date of when) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Hora de ler', body: `Sua meta de hoje é de ${goal} min. Que tal abrir o livro?` },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    });
  }
}
