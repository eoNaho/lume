import { Alert } from 'react-native';
import { tNow } from '@/core/i18n';
import { uploadBook, type ImportResult } from '@/data/server/files';
import { isLoggedIn } from '@/data/server/session';
import { toast } from '@/ui/Toast';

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
    added.length ? tNow('files.report.added', { n: added.length }) : '',
    restored.length ? tNow('files.report.restored', { n: restored.length }) : '',
    duplicates.length ? tNow('files.report.duplicates', { n: duplicates.length }) : '',
  ].filter(Boolean);
  if (parts.length) toast.show(parts.join(' · '));
  if (failed.length) {
    Alert.alert(tNow('files.report.failedTitle'), failed.map((f) => `${f.name}: ${f.error}`).join('\n'));
  }
}
