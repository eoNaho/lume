import { View } from 'react-native';
import { syncEngine, useSyncState } from '@/data/sync/engine';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const COLLECTION_LABEL: Record<string, string> = {
  books: 'Livro',
  notes: 'Nota',
  collections: 'Coleção',
  sessions: 'Sessão de leitura',
  bookmarks: 'Marcador',
  themes: 'Tema',
  settings: 'Preferências',
};

/** Seção dos Ajustes: edições suas que outro aparelho substituiu por versões mais novas, com a opção de manter a sua. */
export function ConflictsSection() {
  const { c } = useTheme();
  const { conflicts } = useSyncState();
  if (conflicts.length === 0) return null;

  return (
    <Reveal i={5} style={{ gap: 10, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="label" color="faint">Alterações substituídas</Text>
        <Button label="Dispensar todas" variant="ghost" size="sm" onPress={() => syncEngine.dismissConflicts()} />
      </View>
      <Text variant="small" color="dim">
        Estes itens foram editados aqui e em outro aparelho. Ficou a versão mais recente; se preferir a sua, é só manter.
      </Text>
      {conflicts.map((k) => (
        <View key={k.key} style={{ borderRadius: 20, padding: 14, backgroundColor: c.surface2, gap: 10 }}>
          <View>
            <Text variant="caption" color="faint">{COLLECTION_LABEL[k.collection] ?? k.collection}</Text>
            <Text variant="body" weight={700} numberOfLines={2}>{k.title}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label="Manter a minha versão" variant="accent" size="sm" onPress={() => void syncEngine.resolveConflict(k.key, true)} />
            <Button label="Aceitar a nova" variant="ghost" size="sm" onPress={() => void syncEngine.resolveConflict(k.key, false)} />
          </View>
        </View>
      ))}
    </Reveal>
  );
}
