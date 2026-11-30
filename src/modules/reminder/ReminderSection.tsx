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
  const { enabled, inactiveBooks, weeklySummary, hour, minute, set } = useReminder();
  const [denied, setDenied] = useState(false);

  const apply = (patch: Parameters<typeof set>[0]) => {
    set(patch);
    void replan().catch(() => {});
  };

  const toggle = async (key: 'enabled' | 'inactiveBooks' | 'weeklySummary', on: boolean) => {
    if (on && !(await ensurePermission())) {
      setDenied(true);
      return;
    }
    setDenied(false);
    apply({ [key]: on });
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
          <Switch value={enabled} onValueChange={(v) => void toggle('enabled', v).catch(() => setDenied(true))} accessibilityLabel="Lembrete diário" />
        </View>
        {enabled || inactiveBooks || weeklySummary ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text variant="title" size={28}>{pad2(hour)}:{pad2(minute)}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconButton icon="close" label="Adiantar 15 minutos" tone="ghost" onPress={() => stepMinutes(-15)} />
              <IconButton icon="plus" label="Atrasar 15 minutos" onPress={() => stepMinutes(15)} />
            </View>
          </View>
        ) : null}
        {([
          ['inactiveBooks', 'Livro parado há 7 dias', inactiveBooks],
          ['weeklySummary', 'Fechamento da meta no domingo', weeklySummary],
        ] as const).map(([key, label, value]) => (
          <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text variant="body" style={{ flex: 1 }}>{label}</Text>
            <Switch value={value} accessibilityLabel={label} onValueChange={(on) => void toggle(key, on).catch(() => setDenied(true))} />
          </View>
        ))}
        {denied ? <Text variant="small" color="accent">A permissão de notificações está bloqueada. Libere nas configurações do aparelho.</Text> : null}
      </View>
    </Reveal>
  );
}
