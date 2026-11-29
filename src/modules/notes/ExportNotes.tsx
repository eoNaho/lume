import { useState } from 'react';
import { Alert } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import type { Book, Note } from '@/domain/types';
import { Button } from '@/ui/Button';
import { notesToMarkdown, safeFileName } from './markdown';

/** Encaixado em `detail.actions`: exporta os grifos e notas do livro em Markdown pela folha de compartilhar. */
export function ExportNotes({ book }: { book: Book }) {
  const all = useDocs<Note>(COLL.notes);
  const [busy, setBusy] = useState(false);
  const notes = all.filter((n) => n.bookId === book.id);
  if (notes.length === 0) return null;

  return (
    <Button
      label={busy ? 'Preparando…' : `Exportar notas · ${notes.length}`}
      onPress={async () => {
        if (busy) return;
        setBusy(true);
        try {
          if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhar não está disponível neste aparelho.');
          const file = new File(Paths.cache, `${safeFileName(book.title)}-notas.md`);
          file.create({ overwrite: true });
          file.write(notesToMarkdown(book, notes));
          await Sharing.shareAsync(file.uri, { mimeType: 'text/markdown', dialogTitle: `Notas de ${book.title}`, UTI: 'net.daringfireball.markdown' });
        } catch (e) {
          Alert.alert('Não deu para exportar', e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
