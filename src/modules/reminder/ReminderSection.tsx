import { useState } from 'react';
import { Switch, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { ensurePermission, replan } from './notify';
import { pad2 } from './plan';
import { useReminder } from './store';

/** Seção "Lembrete" dos Ajustes (slot `settings.sections`). */
export function ReminderSection() {
  const { c } = useTheme();
  const { enabled, hour, minute, set } = useReminder();
  const [denied, setDenied] = useState(false);

  const apply = (patch: Parameters<typeof set>[0]) => {
    set(patch);
    void replan();
  };

  const toggle = async (on: boolean) => {
    if (on && !(await ensurePermission())) {
      setDenied(true);
      return;
    }
    setDenied(false);
    apply({ enabled: on });
  };

  const stepMinutes = (delta: number) => {
    const total = (hour * 60 + minute + delta + 1440) % 1440;
    apply({ hour: Math.floor(total / 60), minute: total % 60 });
  };

  return (
    <Reveal i={4} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">Lembrete diário</Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text variant="body" weight={700}>Avisar para ler</Text>
            <Text variant="small" color="dim">Some quando você já bateu a meta do dia.</Text>
          </View>
          <Switch value={enabled} onValueChange={(v) => void toggle(v)} accessibilityLabel="Lembrete diário" />
        </View>
        {enabled ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="title" size={28}>{pad2(hour)}:{pad2(minute)}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconButton icon="close" label="Adiantar 15 minutos" tone="ghost" onPress={() => stepMinutes(-15)} />
              <IconButton icon="plus" label="Atrasar 15 minutos" onPress={() => stepMinutes(15)} />
            </View>
          </View>
        ) : null}
        {denied ? <Text variant="small" color="accent">A permissão de notificações está bloqueada. Libere nas configurações do aparelho.</Text> : null}
      </View>
    </Reveal>
  );
}
