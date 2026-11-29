import { useState } from 'react';
import { Alert } from 'react-native';
import { importBook, uploadBook } from '@/data/server/files';
import { isLoggedIn } from '@/data/server/session';
import { IconButton } from '@/ui/Button';

/** Botão "+" da Estante: importa um EPUB/PDF/CBZ do aparelho e, se houver servidor, já envia. */
export function ImportButton() {
  const [busy, setBusy] = useState(false);
  return (
    <IconButton
      icon="plus"
      label={busy ? 'Importando livro' : 'Importar livro'}
      tone="accent"
      onPress={async () => {
        if (busy) return;
        setBusy(true);
        try {
          const book = await importBook();
          if (book && isLoggedIn()) {
            uploadBook(book).catch(() => {
              /* o envio pode ser refeito na tela do livro */
            });
          }
        } catch (e) {
          Alert.alert('Não deu para importar', e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
