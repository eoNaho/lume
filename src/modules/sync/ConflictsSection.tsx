import { View } from 'react-native';
import { useT, type MessageKey } from '@/core/i18n';
import { syncEngine, useSyncState } from '@/data/sync/engine';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const COLLECTIONS = new Set(['books', 'notes', 'collections', 'sessions', 'bookmarks', 'themes', 'settings']);

/** Seção dos Ajustes: edições suas que outro aparelho substituiu por versões mais novas, com a opção de manter a sua. */
export function ConflictsSection() {
  const t = useT();
  const { c } = useTheme();
  const { conflicts } = useSyncState();
  if (conflicts.length === 0) return null;

  return (
    <Reveal i={5} style={{ gap: 10, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="label" color="faint">{t('sync.conflicts.title')}</Text>
        <Button label={t('sync.conflicts.dismissAll')} variant="ghost" size="sm" onPress={() => syncEngine.dismissConflicts()} />
      </View>
      <Text variant="small" color="dim">
        {t('sync.conflicts.hint')}
      </Text>
      {conflicts.map((k) => (
        <View key={k.key} style={{ borderRadius: 20, padding: 14, backgroundColor: c.surface2, gap: 10 }}>
          <View>
            <Text variant="caption" color="faint">{COLLECTIONS.has(k.collection) ? t(`sync.collection.${k.collection}` as MessageKey) : k.collection}</Text>
            <Text variant="body" weight={700} numberOfLines={2}>{k.title}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label={t('sync.conflicts.keepMine')} variant="accent" size="sm" onPress={() => void syncEngine.resolveConflict(k.key, true)} />
            <Button label={t('sync.conflicts.acceptNew')} variant="ghost" size="sm" onPress={() => void syncEngine.resolveConflict(k.key, false)} />
          </View>
        </View>
      ))}
    </Reveal>
  );
}
