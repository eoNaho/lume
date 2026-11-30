import { Alert } from 'react-native';
import { uploadBook, type ImportResult } from '@/data/server/files';
import { isLoggedIn } from '@/data/server/session';
import { toast } from '@/ui/Toast';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Conta o que a importação fez (aviso curto) e lista o que falhou; envia ao servidor os livros novos, se houver login. */
export function reportImport({ added, restored, duplicates, failed }: ImportResult) {
  if (isLoggedIn()) {
    for (const book of added) {
      uploadBook(book).catch(() => {
        /* o envio pode ser refeito na tela do livro */
      });
    }
  }
  const parts = [
    added.length ? plural(added.length, 'livro importado', 'livros importados') : '',
    restored.length ? plural(restored.length, 'arquivo reconectado', 'arquivos reconectados') : '',
    duplicates.length ? plural(duplicates.length, 'já estava na estante', 'já estavam na estante') : '',
  ].filter(Boolean);
  if (parts.length) toast.show(parts.join(' · '));
  if (failed.length) {
    Alert.alert('Alguns arquivos não foram importados', failed.map((f) => `${f.name}: ${f.error}`).join('\n'));
  }
}
