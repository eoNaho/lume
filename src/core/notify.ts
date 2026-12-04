import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { tNow } from '@/core/i18n';

/**
 * Aviso de que algo demorado terminou (um livro chegou à estante). Só aparece com o app em segundo plano:
 * na frente, a própria tela já mostra. Sem permissão de notificação, não faz nada.
 */

const CHANNEL = 'lume-downloads';
let channel: Promise<unknown> | null = null;
let asked = false;

/**
 * Pede a permissão uma vez, quando a pessoa começa algo que pode terminar com o app fechado (um download).
 * Só pergunta se ainda não respondeu; recusou antes, fica quieto.
 */
export async function askNotifyPermissionOnce(): Promise<void> {
  if (asked) return;
  asked = true;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted || cur.status !== 'undetermined' || !cur.canAskAgain) return;
  await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: false } });
}

export async function notifyInBackground(title: string, body: string): Promise<void> {
  if (AppState.currentState === 'active') return;
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  if (Platform.OS === 'android') {
    channel ??= Notifications.setNotificationChannelAsync(CHANNEL, {
      name: tNow('common.notifyChannel'),
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    await channel;
  }
  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  });
}
