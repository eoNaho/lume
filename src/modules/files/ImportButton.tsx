import { useState } from 'react';
import { Alert } from 'react-native';
import { toast } from '@/ui/Toast';
import { useT } from '@/core/i18n';
import { importBooks } from '@/data/server/files';
import { IconButton } from '@/ui/Button';
import { reportImport } from './report';

/** Botão "+" da Estante: importa EPUB/PDF/CBZ do aparelho (vários de uma vez) e, se houver servidor, já envia. */
export function ImportButton() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  return (
    <IconButton
      icon="plus"
      label={busy ? (progress && progress[1] > 1 ? t('files.importingProgress', { done: progress[0], total: progress[1] }) : t('files.importing')) : t('files.import')}
      tone="accent"
      onPress={async () => {
        if (busy) return;
        setBusy(true);
        try {
          reportImport(await importBooks((done, total) => {
            setProgress([done, total]);
            if (total > 1 && done < total) toast.show(t('files.importingProgress', { done, total }));
          }));
        } catch (e) {
          Alert.alert(t('files.importFailed'), e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
          setProgress(null);
        }
      }}
    />
  );
}
