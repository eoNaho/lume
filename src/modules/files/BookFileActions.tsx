import { useState } from 'react';
import { View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { attachBookFile, deleteFromServer, downloadBook, hasLocalFile, localFileOf, removeLocalFile, uploadBook, useRemoteFiles } from '@/data/server/files';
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
  const t = useT();
  const nav = useNav();
  const token = useServer((s) => s.token);
  const remote = useRemoteFiles((s) => s.files[book.id]);
  const progress = useRemoteFiles((s) => s.busy[book.id] ?? (book.libraryId ? s.busy[libraryKey(book.libraryId)] : undefined));
  const [error, setError] = useState<string | null>(null);
  const [checkingCopy, setCheckingCopy] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [tick, setTick] = useState(0); // força reler o disco depois de baixar/remover

  const local = hasLocalFile(book) && localFileOf(book).size > 0;
  let localSize: number | null = null;
  if (local) {
    try { localSize = localFileOf(book).size; } catch { /* O arquivo pode ter sido removido. */ }
  }
  const localFormat = (book.uri?.match(/\.([^.]+)$/)?.[1] || book.format).toUpperCase();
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
        if (useServer.getState().token !== token) throw new Error(t('files.sessionChanged'));
      } finally {
        setCheckingCopy(false);
      }
    }
    removeLocalFile(book);
  });

  const inCatalog = !!book.libraryId;
  const where = local && remote ? t('files.where.deviceAndServer') : local && inCatalog ? t('files.where.deviceAndCatalog') : local ? t('files.where.deviceOnly') : remote ? t('files.where.serverOnly') : inCatalog ? t('files.where.catalog') : t('files.where.unavailable');

  return (
    <View style={{ gap: 10, marginTop: 14, backgroundColor: c.surface2, borderRadius: 20, padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="cloud" size={18} color={c.dim} />
        <View style={{ flex: 1 }}>
          <Text variant="body" weight={700}>{where}</Text>
          {local ? <Text variant="caption" color="dim">{localFormat}{localSize !== null ? ` · ${mb(localSize)}` : ''}</Text> : null}
          {remote ? <Text variant="caption" color="dim">{remote.filename} · {mb(remote.size)}</Text> : null}
        </View>
        {working ? <Text variant="small" color="dim">{Math.round((progress ?? 0) * 100)}%</Text> : null}
      </View>

      {!local && !remote && !inCatalog ? (
        <View style={{ gap: 8 }}>
          <Button label={attaching ? t('files.attaching') : t('files.attach')} variant="accent"
            onPress={attaching ? undefined : () => {
              setAttaching(true);
              void run(async () => { await attachBookFile(book.id); }).finally(() => setAttaching(false));
            }} />
          {token ? (
            <Button
              label={t('files.searchSources')}
              variant="ghost"
              onPress={() => nav.navigate('ServerLibrary', { query: [book.title, book.author].filter(Boolean).join(' '), tab: 'sources' })}
            />
          ) : null}
        </View>
      ) : null}
      {working ? null : token ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {local && !remote && !inCatalog ? <Button label={t('files.upload')} icon="upload" variant="accent" size="sm" onPress={() => void run(() => uploadBook(book))} /> : null}
          {!local && remote ? <Button label={t('files.download')} icon="download" variant="accent" size="sm" onPress={() => void run(() => downloadBook(book))} /> : null}
          {!local && !remote && inCatalog ? <Button label={t('files.downloadCatalog')} icon="download" variant="accent" size="sm" onPress={() => void run(async () => void (await downloadCatalogBook(book)))} /> : null}
          {local && (remote || inCatalog) ? (
            <Button
              label={checkingCopy ? t('files.checkingCopy') : t('files.freeSpace')}
              variant="ghost"
              size="sm"
              onPress={checkingCopy ? undefined : () => void freeSpace()}
            />
          ) : null}
          {remote ? <Button label={t('files.removeServer')} variant="ghost" size="sm" onPress={() => void run(() => deleteFromServer(book))} /> : null}
        </View>
      ) : (
        <Text variant="small" color="dim">{t('files.signInHint')}</Text>
      )}
      {error ? <Text variant="small" color="accent">{error}</Text> : null}
    </View>
  );
}
