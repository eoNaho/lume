import { useState } from 'react';
import { Alert, View } from 'react-native';
import { hasLocalFile, useRemoteFiles } from '@/data/server/files';
import { publishToLibrary } from '@/data/server/library';
import { useServer } from '@/data/server/session';
import type { Book } from '@/domain/types';
import { Button } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { toast } from '@/ui/Toast';

/** Encaixado em `detail.actions`: publica um livro seu no catálogo, para todas as pessoas do servidor baixarem. */
export function PublishButton({ book }: { book: Book }) {
  const token = useServer((s) => s.token);
  const remote = useRemoteFiles((s) => s.files[book.id]);
  const [busy, setBusy] = useState(false);
  if (!token || book.libraryId || (!remote && !hasLocalFile(book))) return null;

  const publish = async () => {
    setBusy(true);
    try {
      await publishToLibrary(book);
      haptic.success();
      toast.show(`"${book.title}" está no catálogo do servidor`);
    } catch (e) {
      Alert.alert('Não deu para publicar', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ marginTop: 10 }}>
      <Button
        label={busy ? 'Publicando…' : 'Publicar no catálogo do servidor'}
        icon="upload"
        onPress={() => {
          if (busy) return;
          Alert.alert('Publicar no catálogo?', 'Todas as pessoas deste servidor poderão baixar este livro. Publique só o que você pode compartilhar.', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Publicar', onPress: () => void publish() },
          ]);
        }}
      />
    </View>
  );
}
