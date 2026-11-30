import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Switch, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Application from 'expo-application';
import { useNav } from '@/core/routes';
import { clearDiagnosticLogs, diagnosticReport, readDiagnosticLogs, recordDiagnostic, type DiagnosticLog } from '@/core/diagnostics';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { checkForUpdates, dismissUpdate, installedVersion, setAutomatic, updatesEnabled, useUpdates } from './store';
import { ReleaseNotes } from './ReleaseNotes';
import { prepareUpdateFile } from '@/data/updates/download';

export function UpdatesSection() {
  const { c } = useTheme();
  const { ready, checking, result, error, lastAttempt, automatic } = useUpdates();
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadPhase, setDownloadPhase] = useState<'download' | 'verify' | 'install'>('download');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const downloadLock = useRef(false);
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState<DiagnosticLog[]>([]);
  useEffect(() => { void readDiagnosticLogs().then(setLogs); }, []);
  if (!installedVersion) return null;
  const offer = result?.kind === 'available' ? result.offer : null;
  const status = error ? 'Não foi possível verificar.'
    : result?.kind === 'latest' ? 'Você está na versão mais recente.'
    : result?.kind === 'incompatible' ? 'A atualização disponível é incompatível com este aparelho.'
    : null;

  const downloadUpdate = async () => {
    if (!offer || downloadLock.current) return;
    downloadLock.current = true;
    setDownloading(true);
    setDownloadError(null);
    setDownloadProgress(0);
    try {
      const destination = new File(Paths.cache, offer.apk);
      const apk = await prepareUpdateFile(destination, offer.sha256, async () => {
        const controller = new AbortController();
        let timedOut = false;
        let timer: ReturnType<typeof setTimeout>;
        const watch = () => {
          clearTimeout(timer);
          timer = setTimeout(() => { timedOut = true; controller.abort(); }, 60_000);
        };
        watch();
        try {
          return await File.downloadFileAsync(offer.url, destination, {
            idempotent: true,
            signal: controller.signal,
            onProgress: ({ bytesWritten, totalBytes }) => {
              watch();
              setDownloadProgress(totalBytes > 0 ? Math.min(1, bytesWritten / totalBytes) : null);
            },
          });
        } catch (error) {
          if (timedOut) throw new Error('O download ficou sem resposta. Confira a conexão e tente novamente.');
          throw error;
        } finally {
          clearTimeout(timer!);
        }
      }, setDownloadPhase);
      setDownloadPhase('install');
      try {
        await apk.preview({ title: `Lume ${offer.version}`, mimeType: 'application/vnd.android.package-archive' });
      } catch (error) {
        await recordDiagnostic('abrir instalador', error);
        throw new Error('Não consegui abrir o instalador do Android. Confira se o instalador de pacotes está ativado e tente novamente.');
      }
    } catch (e) {
      await recordDiagnostic('atualização e instalação', e);
      setDownloadError(e instanceof Error ? e.message : 'Não foi possível baixar ou abrir o instalador.');
    } finally {
      downloadLock.current = false;
      setDownloading(false);
      setDownloadProgress(null);
      void readDiagnosticLogs().then(setLogs);
    }
  };

  const openIssue = async () => {
    const report = diagnosticReport((await readDiagnosticLogs()).slice(0, 12));
    const body = `## O que aconteceu?\n\nDescreva o problema e como reproduzi-lo.\n\n## Logs do Lume\n\n\`\`\`json\n${report.slice(0, 6000)}\n\`\`\``;
    const title = `[Bug] Lume ${installedVersion} · Android`;
    const url = `https://github.com/eoNaho/lume/issues/new?labels=bug&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    try { await Linking.openURL(url); }
    catch (e) { await recordDiagnostic('suporte', e); toast.show('Não foi possível abrir o GitHub.'); }
  };

  const clearLogs = () => Alert.alert('Limpar logs?', 'Isso remove os registros locais de erros do Lume.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Limpar', style: 'destructive', onPress: () => void clearDiagnosticLogs().then(() => setLogs([])) },
  ]);

  return (
    <Reveal style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">Atualizações</Text>
      <View style={{ borderRadius: 20, padding: 14, gap: 12, backgroundColor: c.surface2 }}>
        <Text variant="body" weight={700}>Versão instalada · {installedVersion}</Text>
        {updatesEnabled ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text variant="small" style={{ flex: 1 }}>Verificar automaticamente</Text>
              <Switch
                value={automatic}
                disabled={!ready}
                onValueChange={(value) => void setAutomatic(value).catch(() => toast.show('Não foi possível salvar a preferência.'))}
                accessibilityLabel="Verificar atualizações automaticamente"
              />
            </View>
            {lastAttempt ? <Text variant="caption" color="dim">Última consulta · {new Date(lastAttempt).toLocaleString('pt-BR')}</Text> : null}
            <Button
              label={checking ? 'Verificando…' : 'Verificar agora'}
              variant="ghost"
              style={{ alignSelf: 'flex-start' }}
              onPress={ready && !checking ? () => void checkForUpdates() : undefined}
            />
            {status ? <Text variant="small" accessibilityLiveRegion="polite">{status}</Text> : null}
            {error ? <Text variant="small" color="dim">{error}</Text> : null}
            {offer ? (
              <>
                <Text variant="title">Lume {offer.version}</Text>
                {offer.notes ? <ReleaseNotes markdown={offer.notes} /> : null}
                <Button
                  label={downloading ? (downloadPhase === 'verify' ? 'Verificando arquivo…' : downloadPhase === 'install' ? 'Abrindo instalador…' : 'Baixando atualização…') : downloadError ? 'Tentar novamente' : 'Baixar e instalar'}
                  icon="download"
                  variant="accent"
                  style={{ alignSelf: 'flex-start' }}
                  onPress={downloading ? undefined : () => void downloadUpdate()}
                />
                {downloading && downloadPhase === 'download' && downloadProgress !== null ? <Text variant="caption" color="dim">Download · {Math.round(downloadProgress * 100)}%</Text> : null}
                {downloadError ? <Text variant="small" color="accent" accessibilityLiveRegion="polite">{downloadError}</Text> : null}
                <Text variant="caption" color="faint">O Lume verifica a integridade do APK antes de abrir o instalador do Android.</Text>
              </>
            ) : null}
          </>
        ) : (
          <Text variant="small" color="dim">O canal de atualizações do GitHub está disponível no APK oficial para Android.</Text>
        )}
      </View>
      <View style={{ borderRadius: 20, padding: 14, gap: 10, backgroundColor: c.surface2 }}>
        <Text variant="body" weight={700}>Logs e suporte</Text>
        <Text variant="small" color="dim">Erros recentes ficam guardados apenas neste aparelho. Revise os logs antes de enviar; eles podem conter detalhes técnicos.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button label={showLogs ? 'Ocultar logs' : `Ver logs (${logs.length})`} variant="ghost" onPress={() => setShowLogs((value) => !value)} />
          <Button label="Abrir issue no GitHub" variant="accent" onPress={() => void openIssue()} />
        </View>
        {showLogs ? <>
          {logs.length ? logs.slice(0, 12).map((entry) => (
            <View key={entry.id} style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8, gap: 3 }}>
              <Text variant="caption" color="faint">{new Date(entry.at).toLocaleString('pt-BR')} · {entry.area}</Text>
              <Text variant="small" color="dim">{entry.message}</Text>
            </View>
          )) : <Text variant="small" color="faint">Nenhum erro registrado.</Text>}
          {logs.length ? <Button label="Limpar logs" variant="ghost" style={{ alignSelf: 'flex-start' }} onPress={clearLogs} /> : null}
          <Text variant="caption" color="faint">App {Application.nativeApplicationVersion ?? 'desconhecido'} · Build {Application.nativeBuildVersion ?? 'desconhecido'}</Text>
        </> : null}
      </View>
    </Reveal>
  );
}

export function UpdateNotice() {
  const nav = useNav();
  const { c } = useTheme();
  const { automatic, result, dismissed } = useUpdates();
  const offer = result?.kind === 'available' ? result.offer : null;
  if (!updatesEnabled || !automatic || !offer || offer.versionCode <= dismissed) return null;

  return (
    <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, gap: 12, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1, gap: 8 }}>
        <Text variant="body" weight={700}>Lume {offer.version} disponível</Text>
        <Button label="Ver atualização" variant="ghost" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => nav.navigate('Settings', {})} />
      </View>
      <IconButton
        icon="close"
        label="Dispensar aviso desta versão"
        tone="ghost"
        onPress={() => void dismissUpdate(offer.versionCode).catch(() => toast.show('Não foi possível dispensar o aviso.'))}
      />
    </View>
  );
}
