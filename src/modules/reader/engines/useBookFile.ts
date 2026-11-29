import { useEffect, useState } from 'react';
import type { File } from 'expo-file-system';
import { localFileOf } from '@/data/server/files';
import type { Book } from '@/domain/types';

export type FileState = { state: 'missing' } | { state: 'ready'; file: File };

/** Acha o arquivo do livro neste aparelho. Se não houver, o motor mostra o aviso para baixar do servidor. */
export function useBookFile(book: Book): FileState {
  const [st, setSt] = useState<FileState>(() => {
    const f = localFileOf(book);
    return f?.exists ? { state: 'ready', file: f } : { state: 'missing' };
  });
  useEffect(() => {
    const f = localFileOf(book);
    setSt(f?.exists ? { state: 'ready', file: f } : { state: 'missing' });
  }, [book.id, book.format, book.uri]);
  return st;
}
