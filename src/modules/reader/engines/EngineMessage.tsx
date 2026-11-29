import { ActivityIndicator, View } from 'react-native';
import type { ReaderTheme } from '@/theme/tokens';
import { Text } from '@/ui/Text';

/** Estados do motor (carregando, sem arquivo, erro) no estilo do tema de leitura. */
export function EngineMessage({ theme, title, body, busy }: { theme: ReaderTheme; title: string; body?: string; busy?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 }}>
      {busy ? <ActivityIndicator color={theme.sub} /> : null}
      <Text variant="headline" color={theme.fg} align="center">{title}</Text>
      {body ? <Text variant="body" color={theme.sub} align="center">{body}</Text> : null}
    </View>
  );
}

export const MISSING_FILE = {
  title: 'Arquivo não está neste aparelho',
  body: 'Abra a tela do livro e toque em "Baixar para este aparelho".',
};
