import { View } from 'react-native';
import { useNav } from '@/core/routes';
import { useSyncState } from '@/data/sync/engine';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';

export const STATUS_LABEL = {
  disabled: 'Sem conta',
  idle: 'Sincronizado',
  syncing: 'Sincronizando',
  offline: 'Offline',
  error: 'Erro',
} as const;

/** Pílula no topo do Início com o estado da nuvem. Toque abre os Ajustes, onde fica a conta. */
export function SyncPill() {
  const { c, accent } = useTheme();
  const nav = useNav();
  const { status } = useSyncState();
  const dot = status === 'idle' ? '#5FB57A' : status === 'syncing' ? accent : status === 'error' ? accent : c.faint;
  return (
    <PressableScale
      accessibilityLabel={`Nuvem: ${STATUS_LABEL[status]}. Abrir ajustes`}
      onPress={() => nav.navigate('Settings', {})}
      style={{ height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.surface2, flexDirection: 'row', alignItems: 'center', gap: 6 }}
    >
      <Icon name="cloud" size={16} color={c.dim} />
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} />
      <Text variant="caption" color="dim">{STATUS_LABEL[status]}</Text>
    </PressableScale>
  );
}
