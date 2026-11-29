import { Switch, View } from 'react-native';
import { usePrefs } from '@/core/prefs';
import { useTheme } from '@/theme/useTheme';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Interruptor dos Ajustes: liberar a busca de dados na internet. Desligado, nada sai do aparelho. */
export function OnlineMetadataSection() {
  const { c } = useTheme();
  const enabled = usePrefs((s) => s.prefs.onlineMetadata);
  const set = usePrefs((s) => s.set);
  return (
    <Reveal i={6} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">Dados online</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text variant="body" weight={700}>Buscar dados do livro na Open Library</Text>
          <Text variant="small" color="dim">
            Mostra um botão na tela do livro. Ao tocar nele, o título e o autor são enviados à Open Library para trazer páginas, gênero e capa. Nada é enviado sem o toque.
          </Text>
        </View>
        <Switch value={enabled} onValueChange={(v) => set({ onlineMetadata: v })} accessibilityLabel="Buscar dados do livro na Open Library" />
      </View>
    </Reveal>
  );
}
