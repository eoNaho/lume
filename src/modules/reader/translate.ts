import { Linking, Platform, Share } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import { translateUrl } from '@/data/books/selection';

/** Abre o tradutor do aparelho (Android) ou o Google Tradutor; se falhar, a folha de compartilhar. */
export async function openTranslate(text: string, to: 'pt' | 'en' | 'es' | 'fr'): Promise<void> {
  const snippet = text.trim().slice(0, 1800);
  if (!snippet) return;
  if (Platform.OS === 'android') {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.PROCESS_TEXT', {
        extra: {
          'android.intent.extra.PROCESS_TEXT': snippet,
          'android.intent.extra.PROCESS_TEXT_READONLY': true,
        },
        type: 'text/plain',
      });
      return;
    } catch {
      /* nenhum app de traduzir instalado: cai no navegador */
    }
  }
  try {
    await Linking.openURL(translateUrl(snippet, to));
  } catch {
    await Share.share({ message: snippet }).catch(() => {});
  }
}
