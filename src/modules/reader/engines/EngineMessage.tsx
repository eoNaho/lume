import { ActivityIndicator, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useServer } from '@/data/server/session';
import type { Book } from '@/domain/types';
import type { ReaderTheme } from '@/theme/tokens';
import { Button } from '@/ui/Button';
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

/** Mensagem traduzida quando o arquivo ainda não foi baixado para este aparelho. */
export function MissingFileMessage({ theme, book }: { theme: ReaderTheme; book: Book }) {
  const t = useT();
  const nav = useNav();
  const connected = useServer((s) => !!s.token);
  const query = [book.title, book.author].filter(Boolean).join(' ').trim();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 }}>
    <Text variant="headline" color={theme.fg} align="center">{t('reader.missing.title')}</Text>
    <Text variant="body" color={theme.sub} align="center">{t('reader.missing.body')}</Text>
    <Button label={t('reader.missing.action')} variant="light" onPress={() => nav.navigate('BookDetail', { bookId: book.id })} />
    {connected && query ? (
      <Button label={t('reader.missing.sources')} variant="ghost" onPress={() => nav.navigate('ServerLibrary', { query, tab: 'sources' })} />
    ) : null}
  </View>;
}
