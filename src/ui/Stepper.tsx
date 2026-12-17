import { View } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from './Button';
import { Text } from './Text';

/** Valor numérico com botões de menos e mais (metas, tempos...). */
export function Stepper({ label, value, unit, onChange, min, max, step }: { label: string; value: number; unit: string; onChange: (v: number) => void; min: number; max: number; step: number }) {
  const { c } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.surface2, borderRadius: 20, padding: 14 }}>
      <View>
        <Text variant="body" weight={700}>{label}</Text>
        <Text variant="small" color="dim">{value} {unit}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <IconButton icon="minus" label={t('settings.stepper.decrease', { label })} tone="ghost" onPress={() => onChange(Math.max(min, value - step))} />
        <IconButton icon="plus" label={t('settings.stepper.increase', { label })} onPress={() => onChange(Math.min(max, value + step))} />
      </View>
    </View>
  );
}
