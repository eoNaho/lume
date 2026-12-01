import { useState } from 'react';
import { Alert } from 'react-native';
import { useT } from '@/core/i18n';
import { importBooks } from '@/data/server/files';
import { IconButton } from '@/ui/Button';
import { reportImport } from './report';

/** Botão "+" da Estante: importa EPUB/PDF/CBZ do aparelho (vários de uma vez) e, se houver servidor, já envia. */
export function ImportButton() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <IconButton
      icon="plus"
      label={busy ? t('files.importing') : t('files.import')}
      tone="accent"
      onPress={async () => {
        if (busy) return;
        setBusy(true);
        try {
          reportImport(await importBooks());
        } catch (e) {
          Alert.alert(t('files.importFailed'), e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
