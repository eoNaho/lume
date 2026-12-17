import { useState } from 'react';
import { Alert } from 'react-native';
import { Directory, File } from 'expo-file-system';
import { useT } from '@/core/i18n';
import { useDocs } from '@/data/hooks';
import { useBooks } from '@/domain/books';
import { COLL } from '@/domain/actions';
import type { Note } from '@/domain/types';
import { IconButton } from '@/ui/Button';
import { toast } from '@/ui/Toast';
import { notesToVault } from './markdown';

/**
 * Cabeçalho das Notas: grava uma nota por livro, no formato do Obsidian, numa pasta que a pessoa escolhe
 * (normalmente a do cofre). Refazer a exportação troca os arquivos de mesmo nome, sem duplicar.
 */
export function ExportVault({ bookId }: { bookId?: string }) {
  const t = useT();
  const books = useBooks();
  const notes = useDocs<Note>(COLL.notes);
  const [busy, setBusy] = useState(false);
  const scope = bookId ? books.filter((b) => b.id === bookId) : books;
  if (notes.length === 0) return null;

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const directory = await Directory.pickDirectoryAsync();
      const files = notesToVault(scope, notes, t);
      if (files.length === 0) return;
      const existing = new Map<string, File>();
      for (const item of directory.list()) if (item instanceof File) existing.set(item.name.toLowerCase(), item);
      for (const { name, content } of files) {
        try { existing.get(name.toLowerCase())?.delete(); } catch { /* sem permissão para trocar: o novo vira "nome (1)" */ }
        const file = directory.createFile(name, 'text/markdown');
        await file.write(content);
      }
      toast.show(t('notes.vault.done', { n: files.length, folder: directory.name }));
    } catch (e) {
      if (e instanceof Error && /cancel/i.test(e.message)) return;
      Alert.alert(t('notes.exportError'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return <IconButton icon="download" label={t('notes.vault.export')} onPress={() => void run()} />;
}
