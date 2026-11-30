import { useState } from 'react';
import { Alert, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { countDocs, parseBackup } from '@/data/backup';
import { docStore } from '@/data/docStore';
import { CSV_SOURCES, importLibraryCsv, type CsvSource } from '@/data/importCsv';
import type { Book } from '@/domain/types';
import { COLL } from '@/domain/actions';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { dayKey } from '@/core/date';
import { AUTOMATIC_BACKUP_AVAILABLE, BACKUP_COLLECTIONS, backupJson, configureAutomaticBackup, runAutomaticBackup, useAutomaticBackup } from './automatic';

const fail = (title: string, e: unknown) => Alert.alert(title, e instanceof Error ? e.message : String(e));

/** Seção dos Ajustes: salvar todos os dados num arquivo e restaurar dele. Funciona sem servidor. */
export function BackupSection() {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const automatic = useAutomaticBackup();
  const chooseFolder = async () => {
    try {
      const directory = await Directory.pickDirectoryAsync();
      await configureAutomaticBackup({ uri: directory.uri, folder: directory.name, lastBackup: undefined });
      await runAutomaticBackup();
    } catch (e) {
      if (e instanceof Error && /cancel/i.test(e.message)) return;
      fail('Não consegui escolher a pasta', e);
    }
  };

  const exportAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhar não está disponível neste aparelho.');
      const file = new File(Paths.cache, `lume-backup-${dayKey()}.json`);
      file.create({ overwrite: true });
      file.write(backupJson());
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Backup do Lume', UTI: 'public.json' });
    } catch (e) {
      fail('Não deu para exportar', e);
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
      if (total === 0) throw new Error('O backup está vazio.');
      Alert.alert('Restaurar backup?', `${total} itens serão mesclados com o que você tem. Itens com o mesmo código são substituídos pelos do backup; nada é apagado.`, [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          onPress: () => {
            void (async () => {
              for (const [name, docs] of Object.entries(backup.collections)) for (const d of docs) await docStore.put(name, d);
              toast.show(`${total} itens restaurados`);
            })().catch((e) => fail('Não deu para restaurar', e));
          },
        },
      ]);
    } catch (e) {
      fail('Não deu para restaurar', e);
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
      const { books, skipped } = importLibraryCsv(source, text, docStore.snapshot<Book>(COLL.books));
      await docStore.writeBatch(books.map((doc) => ({ collection: COLL.books, doc })));
      toast.show(
        books.length === 0
          ? 'Nenhum livro novo na planilha'
          : `${books.length} ${books.length === 1 ? 'livro importado' : 'livros importados'}${skipped ? ` · ${skipped} pulados` : ''}`,
      );
    } catch (e) {
      fail('Não deu para importar a planilha', e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Reveal i={6} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">BACKUP</Text>
      <View style={{ borderRadius: 20, padding: 14, backgroundColor: c.surface2, gap: 12 }}>
        <Text variant="small" color="dim">
          Salva livros, notas, horas lidas, coleções e temas num arquivo. Os arquivos dos livros não entram: guarde-os no servidor ou no próprio aparelho.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button label={busy ? 'Aguarde…' : 'Exportar backup'} icon="upload" variant="accent" size="sm" onPress={() => void exportAll()} />
          <Button label="Restaurar de arquivo" icon="download" size="sm" onPress={() => void restore()} />
        </View>
        <Text variant="small" color="dim">Importar livros de um CSV. Você pode anexar os arquivos nos detalhes de cada livro.</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {(Object.keys(CSV_SOURCES) as CsvSource[]).map((source) => (
            <Button key={source} label={CSV_SOURCES[source]} accessibilityLabel={`Importar CSV de ${CSV_SOURCES[source]}`}
              variant="ghost" onPress={() => void importCsv(source)} />
          ))}
        </View>
      </View>
      {AUTOMATIC_BACKUP_AVAILABLE ? <View style={{ borderRadius: 20, padding: 14, backgroundColor: c.surface2, gap: 10 }}>
        <Text variant="title">Backup automático</Text>
        <Text variant="small" color="dim">Ao abrir o Lume, o app salva uma cópia JSON na pasta escolhida se o intervalo tiver passado. A cópia é legível por quem tem acesso à pasta.</Text>
        {automatic.folder ? <Text variant="body">{automatic.folder}</Text> : null}
        {automatic.lastBackup ? <Text variant="small" color="dim">Último backup em {new Date(automatic.lastBackup).toLocaleString('pt-BR')}</Text> : null}
        {automatic.error ? <Text variant="small" color="accent" accessibilityLiveRegion="polite">{automatic.error}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[1, 7, 30].map((days) => <Button key={days} label={days === 1 ? 'Diário' : `A cada ${days} dias`}
            variant={automatic.days === days ? 'accent' : 'ghost'}
            onPress={automatic.running ? undefined : () => void configureAutomaticBackup({ days }).then(() => runAutomaticBackup()).catch((e) => fail('Não consegui salvar a frequência', e))} />)}
        </View>
        <Button label={automatic.uri ? 'Trocar pasta' : 'Escolher pasta'} onPress={automatic.running ? undefined : () => void chooseFolder()} />
        {automatic.uri ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button label={automatic.running ? 'Salvando…' : 'Salvar agora'} onPress={automatic.running ? undefined : () => void runAutomaticBackup(true)} />
          <Button label="Desativar" variant="ghost" onPress={automatic.running ? undefined : () => void configureAutomaticBackup({ uri: undefined, folder: undefined, lastBackup: undefined }).catch((e) => fail('Não consegui desativar', e))} />
        </View> : null}
      </View> : null}
    </Reveal>
  );
}
