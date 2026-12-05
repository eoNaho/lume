import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Switch, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Application from 'expo-application';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useLocale, useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { clearDiagnosticLogs, diagnosticPayload, diagnosticReport, logFailure, readDiagnosticLogs, recordDiagnostic, type DiagnosticLog } from '@/core/diagnostics';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { checkForUpdates, dismissUpdate, installedVersion, setAutomatic, updatesEnabled, useUpdates } from './store';
import { ReleaseNotes } from './ReleaseNotes';
import { isInterruptedUpdateDownload, prepareUpdateFile } from '@/data/updates/download';
import { updateErrorKey } from './errorMessage';
import { api } from '@/data/server/api';
import { useServer } from '@/data/server/session';

export function UpdatesSection() {
  const t = useT();
  const locale = useLocale();
  const { c } = useTheme();
  const { ready, checking, result, error, lastAttempt, automatic } = useUpdates();
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadPhase, setDownloadPhase] = useState<'download' | 'verify' | 'install'>('download');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const downloadLock = useRef(false);
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState<DiagnosticLog[]>([]);
  const loggedIn = useServer((s) => !!s.token);
  useEffect(() => { void readDiagnosticLogs().then(setLogs); }, []);
  if (!installedVersion) return null;
  const offer = result?.kind === 'available' ? result.offer : null;
  const status = error ? t('updates.status.error')
    : result?.kind === 'latest' ? t('updates.status.latest')
    : result?.kind === 'incompatible' ? t('updates.status.incompatible')
    : null;

  const downloadUpdate = async () => {
    if (!offer || downloadLock.current) return;
    downloadLock.current = true;
    setDownloading(true);
    setDownloadError(null);
    setDownloadProgress(0);
    let keepAwake = false;
    try {
      try {
        await activateKeepAwakeAsync('lume-update-download');
        keepAwake = true;
      } catch (error) {
        await recordDiagnostic('manter tela ligada durante atualização', error);
      }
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
          if (timedOut) throw new Error(t('updates.download.timeout'));
          if (isInterruptedUpdateDownload(error)) {
            await recordDiagnostic('download de atualização', error);
            throw new Error(t('updates.download.interrupted'));
          }
          throw error;
        } finally {
          clearTimeout(timer!);
        }
      }, setDownloadPhase);
      if (keepAwake) {
        await deactivateKeepAwake('lume-update-download').catch(logFailure('restaurar desligamento da tela'));
        keepAwake = false;
      }
      setDownloadPhase('install');
      try {
        await apk.preview({ title: `Lume ${offer.version}`, mimeType: 'application/vnd.android.package-archive' });
      } catch (error) {
        await recordDiagnostic('abrir instalador', error);
        throw new Error(t('updates.download.installError'));
      }
    } catch (e) {
      await recordDiagnostic('atualização e instalação', e);
      setDownloadError(e instanceof Error ? e.message : t('updates.download.error'));
    } finally {
      if (keepAwake) await deactivateKeepAwake('lume-update-download').catch(logFailure('restaurar desligamento da tela'));
      downloadLock.current = false;
      setDownloading(false);
      setDownloadProgress(null);
      void readDiagnosticLogs().then(setLogs);
    }
  };

  const openIssue = async () => {
    const report = diagnosticReport((await readDiagnosticLogs()).slice(0, 12));
    const body = t('updates.issue.body', { logs: report.slice(0, 6000) });
    const title = t('updates.issue.title', { version: installedVersion ?? t('updates.unknown') });
    const url = `https://github.com/eoNaho/lume/issues/new?labels=bug&title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    try { await Linking.openURL(url); }
    catch (e) { await recordDiagnostic('suporte', e); toast.show(t('updates.githubError')); }
  };

  const sendToServer = async () => {
    try {
      await api('/v1/diagnostics', { body: diagnosticPayload((await readDiagnosticLogs()).slice(0, 80)) });
      toast.show(t('updates.logs.sent'));
    } catch (e) {
      await recordDiagnostic('enviar diagnóstico', e);
      toast.show(t('updates.logs.sendError'));
    }
  };

  const clearLogs = () => Alert.alert(t('updates.logs.clear.title'), t('updates.logs.clear.body'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('updates.logs.clear.confirm'), style: 'destructive', onPress: () => void clearDiagnosticLogs().then(() => setLogs([])) },
  ]);

  return (
    <Reveal style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('updates.title')}</Text>
      <View style={{ borderRadius: 20, padding: 14, gap: 12, backgroundColor: c.surface2 }}>
        <Text variant="body" weight={700}>{t('updates.installed', { version: installedVersion })}</Text>
        {updatesEnabled ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text variant="small" style={{ flex: 1 }}>{t('updates.automatic')}</Text>
              <Switch
                value={automatic}
                disabled={!ready}
                onValueChange={(value) => void setAutomatic(value).catch(() => toast.show(t('updates.prefError')))}
                accessibilityLabel={t('updates.automatic.a11y')}
              />
            </View>
            {lastAttempt ? <Text variant="caption" color="dim">{t('updates.lastCheck', { date: new Date(lastAttempt).toLocaleString(locale) })}</Text> : null}
            <Button
              label={t(checking ? 'updates.checking' : 'updates.check')}
              variant="ghost"
              style={{ alignSelf: 'flex-start' }}
              onPress={ready && !checking ? () => void checkForUpdates() : undefined}
            />
            {status ? <Text variant="small" accessibilityLiveRegion="polite">{status}</Text> : null}
            {error ? <Text variant="small" color="dim">{updateErrorKey(error) ? t(updateErrorKey(error)!) : error}</Text> : null}
            {offer ? (
              <>
                <Text variant="title">Lume {offer.version}</Text>
                {offer.notes ? <ReleaseNotes markdown={offer.notes} /> : null}
                <Button
                  label={downloading ? (t(downloadPhase === 'verify' ? 'updates.download.verifying' : downloadPhase === 'install' ? 'updates.download.installing' : 'updates.download.downloading')) : t(downloadError ? 'updates.retry' : 'updates.download')}
                  icon="download"
                  variant="accent"
                  style={{ alignSelf: 'flex-start' }}
                  onPress={downloading ? undefined : () => void downloadUpdate()}
                />
                {downloading && downloadPhase === 'download' && downloadProgress !== null ? <Text variant="caption" color="dim">{t('updates.download.progress', { percent: Math.round(downloadProgress * 100) })}</Text> : null}
                {downloadError ? <Text variant="small" color="accent" accessibilityLiveRegion="polite">{updateErrorKey(downloadError) ? t(updateErrorKey(downloadError)!) : downloadError}</Text> : null}
                <Text variant="caption" color="faint">{t('updates.integrity')}</Text>
              </>
            ) : null}
          </>
        ) : (
          <Text variant="small" color="dim">{t('updates.unavailable')}</Text>
        )}
      </View>
      <View style={{ borderRadius: 20, padding: 14, gap: 10, backgroundColor: c.surface2 }}>
        <Text variant="body" weight={700}>{t('updates.logs.title')}</Text>
        <Text variant="small" color="dim">{t('updates.logs.hint')}</Text>
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button label={showLogs ? t('updates.logs.hide') : t('updates.logs.show', { n: logs.length })} variant="ghost" onPress={() => setShowLogs((value) => !value)} />
            <Button label={t('updates.logs.issue')} variant="accent" onPress={() => void openIssue()} />
          </View>
          {loggedIn && logs.length ? (
            <Button label={t('updates.logs.send')} variant="ghost" style={{ alignSelf: 'flex-start' }} onPress={() => void sendToServer()} />
          ) : null}
        </View>
        {showLogs ? <>
          {logs.length ? logs.slice(0, 12).map((entry) => (
            <View key={entry.id} style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8, gap: 3 }}>
              <Text variant="caption" color="faint">{new Date(entry.at).toLocaleString(locale)} · {entry.area}</Text>
              <Text variant="small" color="dim">{entry.message}</Text>
            </View>
          )) : <Text variant="small" color="faint">{t('updates.logs.empty')}</Text>}
          {logs.length ? <Button label={t('updates.logs.clear')} variant="ghost" style={{ alignSelf: 'flex-start' }} onPress={clearLogs} /> : null}
          <Text variant="caption" color="faint">{t('updates.build', { app: Application.nativeApplicationVersion ?? t('updates.unknown'), build: Application.nativeBuildVersion ?? t('updates.unknown') })}</Text>
        </> : null}
      </View>
    </Reveal>
  );
}

export function UpdateNotice() {
  const t = useT();
  const nav = useNav();
  const { c } = useTheme();
  const { automatic, result, dismissed } = useUpdates();
  const offer = result?.kind === 'available' ? result.offer : null;
  if (!updatesEnabled || !automatic || !offer || offer.versionCode <= dismissed) return null;

  return (
    <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, gap: 12, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1, gap: 8 }}>
        <Text variant="body" weight={700}>{t('updates.notice.title', { version: offer.version })}</Text>
        <Button label={t('updates.notice.view')} variant="ghost" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => nav.navigate('Settings', {})} />
      </View>
      <IconButton
        icon="close"
        label={t('updates.notice.dismiss')}
        tone="ghost"
        onPress={() => void dismissUpdate(offer.versionCode).catch(() => toast.show(t('updates.notice.dismissError')))}
      />
    </View>
  );
}
