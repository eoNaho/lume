import * as Haptics from 'expo-haptics';

/** Vibração leve. Nunca lança: em aparelho sem motor háptico simplesmente não faz nada. */
export const haptic = {
  tap: () => void Haptics.selectionAsync().catch(() => {}),
  success: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};
