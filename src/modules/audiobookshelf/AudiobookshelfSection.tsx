import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { connectAbs, disconnectAbs, loadAbs, useAbs } from '@/data/abs/client';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Ajustes: conectar ao Audiobookshelf da pessoa (endereço + chave de API) ou desconectar. */
export function AudiobookshelfSection() {
  const { c } = useTheme();
  const t = useT();
  const nav = useNav();
  const { loaded, url, key } = useAbs();
  const [address, setAddress] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!loaded) void loadAbs();
  }, [loaded]);

  const input = { height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: c.bg, color: c.text, fontSize: 15 } as const;

  const connect = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const libs = await connectAbs(address, apiKey);
      setApiKey('');
      setMessage(t('abs.connected', { n: libs.length }));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Reveal i={2} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">Audiobookshelf</Text>
      <View style={{ borderRadius: 20, padding: 14, gap: 10, backgroundColor: c.surface2 }}>
        {key ? (
          <>
            <Text variant="body">{t('abs.connectedTo', { url })}</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button label={t('abs.open')} variant="accent" icon="headphones" onPress={() => nav.navigate('Audiobookshelf', {})} />
              <Button label={t('abs.disconnect')} variant="ghost" onPress={() => void disconnectAbs()} />
            </View>
          </>
        ) : (
          <>
            <Text variant="small" color="dim">{t('abs.intro')}</Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="http://192.168.0.10:13378"
              placeholderTextColor={c.faint}
              accessibilityLabel={t('abs.address')}
              style={input}
            />
            <TextInput
              value={apiKey}
              onChangeText={setApiKey}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              placeholder={t('abs.key')}
              placeholderTextColor={c.faint}
              accessibilityLabel={t('abs.key')}
              onSubmitEditing={() => void connect()}
              style={input}
            />
            <Button label={t(busy ? 'abs.connecting' : 'abs.connect')} variant="accent" onPress={busy ? undefined : () => void connect()} />
          </>
        )}
        {message ? <Text variant="small" color="dim">{message}</Text> : null}
      </View>
    </Reveal>
  );
}
