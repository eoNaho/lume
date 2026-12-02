import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useT } from '@/core/i18n';
import { hasLocalFile, useRemoteFiles } from '@/data/server/files';
import { publishToLibrary } from '@/data/server/library';
import { useServer } from '@/data/server/session';
import type { Book } from '@/domain/types';
import { Button } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { toast } from '@/ui/Toast';

/** Encaixado em `detail.actions`: publica um livro seu no catálogo, para todas as pessoas do servidor baixarem. */
export function PublishButton({ book }: { book: Book }) {
  const t = useT();
  const token = useServer((s) => s.token);
  const remote = useRemoteFiles((s) => s.files[book.id]);
  const [busy, setBusy] = useState(false);
  if (!token || book.libraryId || (!remote && !hasLocalFile(book))) return null;

  const publish = async () => {
    setBusy(true);
    try {
      await publishToLibrary(book);
      haptic.success();
      toast.show(t('serverLibrary.published', { title: book.title }));
    } catch (e) {
      Alert.alert(t('serverLibrary.publishFailed'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ marginTop: 10 }}>
      <Button
        label={t(busy ? 'serverLibrary.publishing' : 'serverLibrary.publish')}
        icon="upload"
        onPress={() => {
          if (busy) return;
          Alert.alert(t('serverLibrary.publishConfirmTitle'), t('serverLibrary.publishConfirmBody'), [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('serverLibrary.publishAction'), onPress: () => void publish() },
          ]);
        }}
      />
    </View>
  );
}
