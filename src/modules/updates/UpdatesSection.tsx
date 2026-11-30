import { useState } from 'react';
import { Switch, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { useNav } from '@/core/routes';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { checkForUpdates, dismissUpdate, installedVersion, setAutomatic, updatesEnabled, useUpdates } from './store';
import { ReleaseNotes } from './ReleaseNotes';

export function UpdatesSection() {
  const { c } = useTheme();
  const { ready, checking, result, error, lastAttempt, automatic } = useUpdates();
  const [downloading, setDownloading] = useState(false);
  if (!installedVersion) return null;
  const offer = result?.kind === 'available' ? result.offer : null;
  const status = error ? 'Não foi possível verificar.'
    : result?.kind === 'latest' ? 'Você está na versão mais recente.'
    : result?.kind === 'incompatible' ? 'A atualização disponível é incompatível com este aparelho.'
    : null;

  const downloadUpdate = async () => {
    if (!offer || downloading) return;
    setDownloading(true);
    try {
      const destination = new File(Paths.cache, offer.apk);
      const apk = await File.downloadFileAsync(offer.url, destination, { idempotent: true });
      await apk.preview({ title: `Lume ${offer.version}`, mimeType: 'application/vnd.android.package-archive' });
    } catch {
      toast.show('Não foi possível baixar ou abrir o instalador. Confira a conexão e tente novamente.');
    } finally {
      setDownloading(false);
    }
  };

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
                  label={downloading ? 'Baixando atualização…' : 'Baixar e instalar'}
                  icon="download"
                  variant="accent"
                  style={{ alignSelf: 'flex-start' }}
                  onPress={downloading ? undefined : () => void downloadUpdate()}
                />
                <Text variant="caption" color="faint">O APK será baixado pelo Lume. O Android pedirá confirmação para instalar.</Text>
              </>
            ) : null}
          </>
        ) : (
          <Text variant="small" color="dim">O canal de atualizações do GitHub está disponível no APK oficial para Android.</Text>
        )}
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
