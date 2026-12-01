import { useT } from '@/core/i18n';
import { statusOf, type Book } from '@/domain/types';
import { setQueued } from '@/domain/actions';
import { Button } from '@/ui/Button';
import { View } from 'react-native';

/** Encaixado em `detail.actions`: entrar/sair da fila. Só faz sentido para livro ainda não começado. */
export function QueueButton({ book }: { book: Book }) {
  const t = useT();
  if (statusOf(book) !== 'unread') return null;
  const queued = book.queuedAt !== undefined;
  return (
    <View style={{ marginTop: 14, alignItems: 'flex-start' }}>
      <Button
        label={queued ? t('queroLer.on') : t('queroLer.add')}
        icon="bookmark"
        variant={queued ? 'accent' : 'surface'}
        size="sm"
        accessibilityLabel={queued ? t('queroLer.a11y.remove') : t('queroLer.a11y.add')}
        onPress={() => void setQueued(book, !queued)}
      />
    </View>
  );
}
