import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { loadOpdsCatalogs, removeOpdsCatalog, saveOpdsCatalog, useOpdsCatalogs } from '@/data/opds/client';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export function OpdsSection() {
  const t = useT();
  const nav = useNav();
  const { c } = useTheme();
  const { loaded, catalogs } = useOpdsCatalogs();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!loaded) void loadOpdsCatalogs();
  }, [loaded]);
  const field = { height: 52, borderRadius: 26, paddingHorizontal: 18, backgroundColor: c.surface2, color: c.text, fontSize: 14 } as const;
  return (
    <Reveal i={7} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('opds.title')}</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 16, gap: 10 }}>
        <Text variant="small" color="dim">{t('opds.hint')}</Text>
        <TextInput value={url} onChangeText={setUrl} placeholder={t('opds.url')} placeholderTextColor={c.faint} autoCapitalize="none" autoCorrect={false} accessibilityLabel={t('opds.url')} style={field} />
        <Button
          label={t(busy ? 'opds.wait' : 'opds.add')}
          variant="accent"
          size="sm"
          onPress={() => {
            if (busy) return;
            setBusy(true);
            setMessage(null);
            void saveOpdsCatalog({ name: '', url })
              .then(() => { setUrl(''); nav.navigate('OpdsCatalog', {}); })
              .catch((e) => setMessage(e instanceof Error ? e.message : String(e)))
              .finally(() => setBusy(false));
          }}
        />
        {catalogs.map((cat) => (
          <View key={cat.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text variant="small" style={{ flex: 1 }} numberOfLines={1}>{cat.url.replace(/^https?:\/\//, '')}</Text>
            <Button size="sm" variant="ghost" label={t('opds.remove')} onPress={() => void removeOpdsCatalog(cat.id)} />
          </View>
        ))}
        {catalogs.length ? <Button label={t('opds.open')} variant="ghost" size="sm" onPress={() => nav.navigate('OpdsCatalog', {})} /> : null}
        {message ? <Text variant="small" color="accent">{message}</Text> : null}
      </View>
    </Reveal>
  );
}
