import { Switch, View } from 'react-native';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useTheme } from '@/theme/useTheme';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Interruptor dos Ajustes: liberar a busca de dados na internet. Desligado, nada sai do aparelho. */
export function OnlineMetadataSection() {
  const t = useT();
  const { c } = useTheme();
  const enabled = usePrefs((s) => s.prefs.onlineMetadata);
  const set = usePrefs((s) => s.set);
  return (
    <Reveal i={6} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('metadata.settingsTitle')}</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="body" weight={700}>{t('metadata.settingsLabel')}</Text>
          <Text variant="small" color="dim">{t('metadata.settingsHint')}</Text>
        </View>
        <Switch value={enabled} onValueChange={(v) => set({ onlineMetadata: v })} accessibilityLabel={t('metadata.settingsLabel')} />
      </View>
    </Reveal>
  );
}
