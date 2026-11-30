import { useState } from 'react';
import { Alert } from 'react-native';
import { importBooks } from '@/data/server/files';
import { IconButton } from '@/ui/Button';
import { reportImport } from './report';

/** Botão "+" da Estante: importa EPUB/PDF/CBZ do aparelho (vários de uma vez) e, se houver servidor, já envia. */
export function ImportButton() {
  const [busy, setBusy] = useState(false);
  return (
    <IconButton
      icon="plus"
      label={busy ? 'Importando livros' : 'Importar livros'}
      tone="accent"
      onPress={async () => {
        if (busy) return;
        setBusy(true);
        try {
          reportImport(await importBooks());
        } catch (e) {
          Alert.alert('Não deu para importar', e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
