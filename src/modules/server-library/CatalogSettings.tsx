import { Switch, View } from 'react-native';
import { usePrefs } from '@/core/prefs';
import { useTheme } from '@/theme/useTheme';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Nos Ajustes: esconder, nas fontes, obras sem arquivo para baixar. */
export function CatalogSettings() {
  const { c } = useTheme();
  const hide = usePrefs((s) => s.prefs.hideUndownloadable);
  const set = usePrefs((s) => s.set);
  return (
    <Reveal i={7} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">Catálogo e fontes</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="body" weight={700}>Ocultar livros sem download</Text>
          <Text variant="small" color="dim">
            Na busca das fontes, some as obras que a fonte encontrou mas não tem arquivo público. O catálogo do servidor continua inteiro.
          </Text>
        </View>
        <Switch
          value={hide}
          onValueChange={(hideUndownloadable) => set({ hideUndownloadable })}
          accessibilityLabel="Ocultar livros sem download"
        />
      </View>
    </Reveal>
  );
}
