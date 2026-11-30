import { useState } from 'react';
import { View } from 'react-native';
import { attachBookFile, deleteFromServer, downloadBook, hasLocalFile, removeLocalFile, uploadBook, useRemoteFiles } from '@/data/server/files';
import { checkLibraryFile, downloadCatalogBook, libraryKey } from '@/data/server/library';
import { useServer } from '@/data/server/session';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Encaixado em `detail.actions`: onde está o arquivo do livro (aparelho, servidor ou os dois). */
export function BookFileActions({ book }: { book: Book }) {
  const { c } = useTheme();
  const token = useServer((s) => s.token);
  const remote = useRemoteFiles((s) => s.files[book.id]);
  const progress = useRemoteFiles((s) => s.busy[book.id] ?? (book.libraryId ? s.busy[libraryKey(book.libraryId)] : undefined));
  const [error, setError] = useState<string | null>(null);
  const [checkingCopy, setCheckingCopy] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [tick, setTick] = useState(0); // força reler o disco depois de baixar/remover

  const local = hasLocalFile(book);
  void tick;
  const working = progress !== undefined;

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setTick((t) => t + 1);
    }
  };

  const freeSpace = () => run(async () => {
    if (checkingCopy) return;
    if (!remote && book.libraryId) {
      setCheckingCopy(true);
      try {
        await checkLibraryFile(book.libraryId);
        if (useServer.getState().token !== token) throw new Error('A sessão mudou. Tente liberar espaço de novo.');
      } finally {
        setCheckingCopy(false);
      }
    }
    removeLocalFile(book);
  });

  const inCatalog = !!book.libraryId;
  const where = local && remote ? 'Neste aparelho e no servidor' : local && inCatalog ? 'Neste aparelho e no catálogo do servidor' : local ? 'Só neste aparelho' : remote ? 'Só no servidor' : inCatalog ? 'No catálogo do servidor' : 'Arquivo indisponível';

  return (
    <View style={{ gap: 10, marginTop: 14, backgroundColor: c.surface2, borderRadius: 20, padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="cloud" size={18} color={c.dim} />
        <View style={{ flex: 1 }}>
          <Text variant="body" weight={700}>{where}</Text>
          {remote ? <Text variant="caption" color="dim">{remote.filename} · {mb(remote.size)}</Text> : null}
        </View>
        {working ? <Text variant="small" color="dim">{Math.round((progress ?? 0) * 100)}%</Text> : null}
      </View>

      {!local && !remote && !inCatalog ? (
        <Button label={attaching ? 'Anexando…' : 'Anexar arquivo'} variant="accent"
          onPress={attaching ? undefined : () => {
            setAttaching(true);
            void run(async () => { await attachBookFile(book.id); }).finally(() => setAttaching(false));
          }} />
      ) : null}
      {token ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {local && !remote && !inCatalog ? <Button label="Enviar ao servidor" icon="upload" variant="accent" size="sm" onPress={() => void run(() => uploadBook(book))} /> : null}
          {!local && remote ? <Button label="Baixar para este aparelho" icon="download" variant="accent" size="sm" onPress={() => void run(() => downloadBook(book))} /> : null}
          {!local && !remote && inCatalog ? <Button label="Baixar do catálogo" icon="download" variant="accent" size="sm" onPress={() => void run(async () => void (await downloadCatalogBook(book)))} /> : null}
          {local && (remote || inCatalog) ? (
            <Button
              label={checkingCopy ? 'Verificando cópia…' : 'Liberar espaço'}
              variant="ghost"
              size="sm"
              onPress={checkingCopy ? undefined : () => void freeSpace()}
            />
          ) : null}
          {remote ? <Button label="Remover do servidor" variant="ghost" size="sm" onPress={() => void run(() => deleteFromServer(book))} /> : null}
        </View>
      ) : (
        <Text variant="small" color="dim">Entre em Ajustes para guardar este livro no seu servidor.</Text>
      )}
      {error ? <Text variant="small" color="accent">{error}</Text> : null}
    </View>
  );
}
