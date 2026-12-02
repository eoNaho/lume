import { useRef, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { useLocale, useT } from '@/core/i18n';
import { createOpdsLink, getOpdsToken, revokeOpdsToken } from '@/data/server/opds';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

export function OpdsAccess({ serverUrl }: { serverUrl: string }) {
  const t = useT();
  const locale = useLocale();
  const [token, setToken] = useState<Awaited<ReturnType<typeof getOpdsToken>> | undefined>();
  const [url, setUrl] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);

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

  const generate = () => void run(async () => {
    const result = await createOpdsLink(serverUrl);
    setToken(result);
    setUrl(result.url);
  });

  const revoke = () => void run(async () => {
    await revokeOpdsToken();
    setToken(null);
    setUrl(undefined);
    setMessage(t('sync.opds.revoked'));
  });

  return (
    <View style={{ gap: 8, alignItems: 'flex-start' }}>
      {token === undefined ? (
        <Button label={t(loading ? 'sync.opds.checking' : 'sync.opds.title')} variant="ghost"
          onPress={() => void run(async () => setToken(await getOpdsToken()))} />
      ) : (
        <>
          <Text variant="body" weight={700}>{t('sync.opds.title')}</Text>
          <Text variant="small" color="dim">{t('sync.opds.hint')}</Text>
          {url ? <Text selectable variant="small" color="dim">{url}</Text> : null}
          {token ? <Text variant="caption" color="dim">
            {t('sync.opds.created', { date: new Date(token.createdAt).toLocaleDateString(locale) })}
            {token.lastUsedAt ? ` · ${t('sync.opds.used', { date: new Date(token.lastUsedAt).toLocaleDateString(locale) })}` : ''}
          </Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button label={t(token ? 'sync.opds.generateNew' : 'sync.opds.generate')} variant="ghost"
              onPress={() => token
                ? Alert.alert(t('sync.opds.replace.title'), t('sync.opds.replace.body'), [
                  { text: t('common.cancel'), style: 'cancel' }, { text: t('sync.opds.replace.confirm'), onPress: generate },
                ])
                : generate()} />
            {url ? <Button label={t('sync.opds.share')} variant="ghost"
              onPress={() => void run(async () => { await Share.share({ message: url }); })} /> : null}
            {token ? <Button label={t('sync.opds.revoke')} variant="ghost" onPress={revoke} /> : null}
          </View>
        </>
      )}
      {loading && token !== undefined ? <Text variant="small" color="dim">{t('sync.opds.wait')}</Text> : null}
      {message ? <Text variant="small" color="dim">{message}</Text> : null}
    </View>
  );
}
