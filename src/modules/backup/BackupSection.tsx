import { useState } from 'react';
import { Alert, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useLocale, useT } from '@/core/i18n';
import { countDocs, parseBackup } from '@/data/backup';
import { docStore } from '@/data/docStore';
import { CSV_SOURCES, importLibraryCsv, type CsvSource } from '@/data/importCsv';
import type { Book } from '@/domain/types';
import { COLL, importKindleClippings } from '@/domain/actions';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { dayKey } from '@/core/date';
import { AUTOMATIC_BACKUP_AVAILABLE, BACKUP_COLLECTIONS, backupJson, configureAutomaticBackup, runAutomaticBackup, useAutomaticBackup } from './automatic';
import { importCalibreFolder } from './calibreImport';
import { booksSnapshot } from '@/domain/books';

const fail = (title: string, e: unknown) => Alert.alert(title, e instanceof Error ? e.message : String(e));

/** Seção dos Ajustes: salvar todos os dados num arquivo e restaurar dele. Funciona sem servidor. */
export function BackupSection() {
  const { c } = useTheme();
  const t = useT();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const automatic = useAutomaticBackup();
  const chooseFolder = async () => {
    try {
      const directory = await Directory.pickDirectoryAsync();
      await configureAutomaticBackup({ uri: directory.uri, folder: directory.name, lastBackup: undefined });
      await runAutomaticBackup();
    } catch (e) {
      if (e instanceof Error && /cancel/i.test(e.message)) return;
      fail(t('backup.folderError'), e);
    }
  };

  const exportAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error(t('backup.shareUnavailable'));
      const file = new File(Paths.cache, `lume-backup-${dayKey()}.json`);
      file.create({ overwrite: true });
      file.write(backupJson());
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: t('backup.shareTitle'), UTI: 'public.json' });
    } catch (e) {
      fail(t('backup.exportError'), e);
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
      if (res.canceled || !res.assets?.[0]) return;
      const picked = new File(res.assets[0].uri);
      const backup = parseBackup(await picked.text(), BACKUP_COLLECTIONS);
      picked.delete();
      const total = countDocs(backup.collections);
      if (total === 0) throw new Error(t('backup.empty'));
      Alert.alert(t('backup.restore.title'), t('backup.restore.body', { n: total }), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('backup.restore.confirm'),
          onPress: () => {
            void (async () => {
              for (const [name, docs] of Object.entries(backup.collections)) for (const d of docs) await docStore.put(name, d);
              toast.show(t('backup.restore.done', { n: total }));
            })().catch((e) => fail(t('backup.restoreError'), e));
          },
        },
      ]);
    } catch (e) {
      fail(t('backup.restoreError'), e);
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async (source: CsvSource) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
      if (res.canceled || !res.assets?.[0]) return;
      const picked = new File(res.assets[0].uri);
      const text = await picked.text().finally(() => {
        if (picked.exists) picked.delete();
      });
      const { books, skipped } = importLibraryCsv(source, text, booksSnapshot());
      await docStore.writeBatch(books.map((doc) => ({ collection: COLL.books, doc })));
      toast.show(
        books.length === 0
          ? t('backup.csv.none')
          : t('backup.csv.done', { n: books.length, skipped }),
      );
    } catch (e) {
      fail(t('backup.csvError'), e);
    } finally {
      setBusy(false);
    }
  };

  const importCalibre = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await importCalibreFolder();
      toast.show(t('backup.calibre.done', { n: r.added, skipped: r.skipped, failed: r.failed }));
    } catch (e) {
      if (e instanceof Error && /cancel/i.test(e.message)) return;
      fail(t('backup.calibreError'), e);
    } finally {
      setBusy(false);
    }
  };

  const importKindle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
      if (res.canceled || !res.assets?.[0]) return;
      const picked = new File(res.assets[0].uri);
      const text = await picked.text().finally(() => {
        if (picked.exists) picked.delete();
      });
      const r = await importKindleClippings(text);
      toast.show(t('backup.kindle.done', { n: r.added, dup: r.duplicates }));
      if (r.missing.length) Alert.alert(t('backup.kindle.missingTitle'), t('backup.kindle.missing', { list: r.missing.slice(0, 15).join('\n') }));
    } catch (e) {
      fail(t('backup.kindleError'), e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Reveal i={6} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('backup.title')}</Text>
      <View style={{ borderRadius: 20, padding: 14, backgroundColor: c.surface2, gap: 12 }}>
        <Text variant="small" color="dim">
          {t('backup.hint')}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button label={t(busy ? 'backup.wait' : 'backup.export')} icon="upload" variant="accent" size="sm" onPress={() => void exportAll()} />
          <Button label={t('backup.restore')} icon="download" size="sm" onPress={() => void restore()} />
        </View>
        <Text variant="small" color="dim">{t('backup.csv.hint')}</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {(Object.keys(CSV_SOURCES) as CsvSource[]).map((source) => (
            <Button key={source} label={CSV_SOURCES[source]} accessibilityLabel={t('backup.csv.import', { source: CSV_SOURCES[source] })}
              variant="ghost" onPress={() => void importCsv(source)} />
          ))}
        </View>
        <Text variant="small" color="dim">{t('backup.calibre.hint')}</Text>
        <Button label={t('backup.calibre.import')} icon="shelf" variant="ghost" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => void importCalibre()} />
        <Text variant="small" color="dim">{t('backup.kindle.hint')}</Text>
        <Button label={t('backup.kindle.import')} icon="note" variant="ghost" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => void importKindle()} />
      </View>
      {AUTOMATIC_BACKUP_AVAILABLE ? <View style={{ borderRadius: 20, padding: 14, backgroundColor: c.surface2, gap: 10 }}>
        <Text variant="title">{t('backup.auto.title')}</Text>
        <Text variant="small" color="dim">{t('backup.auto.hint')}</Text>
        {automatic.folder ? <Text variant="body">{automatic.folder}</Text> : null}
        {automatic.lastBackup ? <Text variant="small" color="dim">{t('backup.auto.last', { date: new Date(automatic.lastBackup).toLocaleString(locale) })}</Text> : null}
        {automatic.error ? <Text variant="small" color="accent" accessibilityLiveRegion="polite">{t(automatic.error.startsWith('O Android') ? 'backup.auto.scheduleError' : 'backup.auto.saveError')}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[1, 7, 30].map((days) => <Button key={days} label={days === 1 ? t('backup.auto.daily') : t('backup.auto.everyDays', { n: days })}
            variant={automatic.days === days ? 'accent' : 'ghost'}
            onPress={automatic.running ? undefined : () => void configureAutomaticBackup({ days }).then(() => runAutomaticBackup()).catch((e) => fail(t('backup.frequencyError'), e))} />)}
        </View>
        <Button label={t(automatic.uri ? 'backup.auto.changeFolder' : 'backup.auto.chooseFolder')} onPress={automatic.running ? undefined : () => void chooseFolder()} />
        {automatic.uri ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button label={t(automatic.running ? 'backup.auto.saving' : 'backup.auto.saveNow')} onPress={automatic.running ? undefined : () => void runAutomaticBackup(true)} />
          <Button label={t('backup.auto.disable')} variant="ghost" onPress={automatic.running ? undefined : () => void configureAutomaticBackup({ uri: undefined, folder: undefined, lastBackup: undefined }).catch((e) => fail(t('backup.disableError'), e))} />
        </View> : null}
      </View> : null}
    </Reveal>
  );
}
