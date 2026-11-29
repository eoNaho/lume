import { useState } from 'react';
import { Alert } from 'react-native';
import { importBooks, uploadBook } from '@/data/server/files';
import { isLoggedIn } from '@/data/server/session';
import { IconButton } from '@/ui/Button';
import { toast } from '@/ui/Toast';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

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
          const { added, restored, duplicates, failed } = await importBooks();
          if (isLoggedIn()) {
            for (const book of added) {
              uploadBook(book).catch(() => {
                /* o envio pode ser refeito na tela do livro */
              });
            }
          }
          const parts = [
            added.length ? `${plural(added.length, 'livro importado', 'livros importados')}` : '',
            restored.length ? `${plural(restored.length, 'arquivo reconectado', 'arquivos reconectados')}` : '',
            duplicates.length ? `${plural(duplicates.length, 'já estava na estante', 'já estavam na estante')}` : '',
          ].filter(Boolean);
          if (parts.length) toast.show(parts.join(' · '));
          if (failed.length) {
            Alert.alert(
              'Alguns arquivos não foram importados',
              failed.map((f) => `${f.name}: ${f.error}`).join('\n'),
            );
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
