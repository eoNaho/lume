import { View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useSyncState } from '@/data/sync/engine';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';

/** Pílula no topo do Início com o estado da nuvem. Toque abre os Ajustes, onde fica a conta. */
export function SyncPill() {
  const { c, accent } = useTheme();
  const nav = useNav();
  const { status } = useSyncState();
  const t = useT();
  const label = t(`sync.status.${status}`);
  const dot = status === 'idle' ? c.text : status === 'syncing' ? accent : status === 'error' ? accent : c.faint;
  return (
    <PressableScale
      accessibilityLabel={t('sync.pill.a11y', { status: label })}
      onPress={() => nav.navigate('Settings', {})}
      style={{ height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 6 }}
    >
      <Icon name="cloud" size={16} color={c.dim} />
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} />
      <Text variant="caption" color="dim">{label}</Text>
    </PressableScale>
  );
}
