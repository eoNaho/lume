import { useRef, useState } from 'react';
import { Share, TextInput, View } from 'react-native';
import { useLocale, useT } from '@/core/i18n';
import { disableKosync, getKosync, kosyncServerUrl, setKosyncPassword, type KosyncStatus } from '@/data/server/kosync';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

/** Sincronizar o progresso com o KOReader (Kobo, Kindle com KOReader...): senha própria e o endereço a configurar. */
export function KosyncAccess({ serverUrl }: { serverUrl: string }) {
  const t = useT();
  const locale = useLocale();
  const { c } = useTheme();
  const [status, setStatus] = useState<KosyncStatus | undefined>();
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string>();
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);
  const address = kosyncServerUrl(serverUrl);

  const run = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setMessage(undefined);
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  if (status === undefined) {
    return (
      <Button label={t(loading ? 'sync.kosync.checking' : 'sync.kosync.title')} variant="ghost"
        onPress={() => void run(async () => setStatus(await getKosync()))} />
    );
  }

  const save = () => void run(async () => {
    if (password.length < 8) throw new Error(t('sync.kosync.short'));
    await setKosyncPassword(password);
    setPassword('');
    setStatus(await getKosync());
    setMessage(t('sync.kosync.saved'));
  });

  return (
    <View style={{ gap: 8, alignSelf: 'stretch' }}>
      <Text variant="body" weight={700}>{t('sync.kosync.title')}</Text>
      <Text variant="small" color="dim">{t('sync.kosync.hint')}</Text>
      <Text selectable variant="small">{t('sync.kosync.server', { url: address })}</Text>
      <Text selectable variant="small">{t('sync.kosync.user', { user: status.username })}</Text>
      {status.enabled && status.createdAt ? (
        <Text variant="caption" color="dim">{t('sync.kosync.since', { date: new Date(status.createdAt).toLocaleDateString(locale) })}</Text>
      ) : null}
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t(status.enabled ? 'sync.kosync.newPassword' : 'sync.kosync.password')}
        placeholderTextColor={c.faint}
        accessibilityLabel={t('sync.kosync.password')}
        onSubmitEditing={save}
        style={{ height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: c.surface3, color: c.text, fontSize: 15 }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button label={t(status.enabled ? 'sync.kosync.change' : 'sync.kosync.enable')} variant="ghost" onPress={save} />
        <Button label={t('sync.kosync.share')} variant="ghost"
          onPress={() => void run(async () => { await Share.share({ message: t('sync.kosync.shareText', { url: address, user: status.username }) }); })} />
        {status.enabled ? (
          <Button label={t('sync.kosync.disable')} variant="ghost"
            onPress={() => void run(async () => { await disableKosync(); setStatus(await getKosync()); setMessage(t('sync.kosync.disabled')); })} />
        ) : null}
      </View>
      <Text variant="caption" color="faint">{t('sync.kosync.limits')}</Text>
      {loading ? <Text variant="small" color="dim">{t('sync.opds.wait')}</Text> : null}
      {message ? <Text variant="small" color="dim">{message}</Text> : null}
    </View>
  );
}
