import { statusOf, type Book } from '@/domain/types';
import { setQueued } from '@/domain/actions';
import { Button } from '@/ui/Button';
import { View } from 'react-native';

/** Encaixado em `detail.actions`: entrar/sair da fila. Só faz sentido para livro ainda não começado. */
export function QueueButton({ book }: { book: Book }) {
  if (statusOf(book) !== 'unread') return null;
  const queued = book.queuedAt !== undefined;
  return (
    <View style={{ marginTop: 14, alignItems: 'flex-start' }}>
      <Button
        label={queued ? 'Na fila: quero ler' : 'Quero ler'}
        icon="bookmark"
        variant={queued ? 'accent' : 'surface'}
        size="sm"
        accessibilityLabel={queued ? 'Tirar da fila quero ler' : 'Pôr na fila quero ler'}
        onPress={() => void setQueued(book, !queued)}
      />
    </View>
  );
}
