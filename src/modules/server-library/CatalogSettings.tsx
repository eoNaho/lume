import { Switch, View } from 'react-native';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useTheme } from '@/theme/useTheme';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Nos Ajustes: esconder, nas fontes, obras sem arquivo para baixar. */
export function CatalogSettings() {
  const { c } = useTheme();
  const t = useT();
  const hide = usePrefs((s) => s.prefs.hideUndownloadable);
  const set = usePrefs((s) => s.set);
  return (
    <Reveal i={7} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('serverLibrary.settings.title')}</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="body" weight={700}>{t('serverLibrary.settings.hide')}</Text>
          <Text variant="small" color="dim">
            {t('serverLibrary.settings.hideHint')}
          </Text>
        </View>
        <Switch
          value={hide}
          onValueChange={(hideUndownloadable) => set({ hideUndownloadable })}
          accessibilityLabel={t('serverLibrary.settings.hide')}
        />
      </View>
    </Reveal>
  );
}
