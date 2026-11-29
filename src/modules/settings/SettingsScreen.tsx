import { TextInput, View } from 'react-native';
import { Slot } from '@/core/Slot';
import { usePrefs } from '@/core/prefs';
import { useNav } from '@/core/routes';
import { accents, type ThemeMode } from '@/theme/tokens';
import { COVER_EFFECTS } from '@/theme/fx';
import { Cover } from '@/ui/Cover';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

declare module '@/core/routes' {
  interface RouteMap {
    Settings: Record<string, never>;
  }
}

const MODES: { id: ThemeMode; label: string; hint: string }[] = [
  { id: 'amoled', label: 'AMOLED', hint: 'Preto puro' },
  { id: 'dark', label: 'Escuro', hint: 'Cinza escuro' },
  { id: 'light', label: 'Claro', hint: 'Creme' },
  { id: 'system', label: 'Sistema', hint: 'Segue o aparelho' },
];

function Stepper({ label, value, unit, onChange, min, max, step }: { label: string; value: number; unit: string; onChange: (v: number) => void; min: number; max: number; step: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.surface2, borderRadius: 20, padding: 14 }}>
      <View>
        <Text variant="body" weight={700}>{label}</Text>
        <Text variant="small" color="dim">{value} {unit}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <IconButton icon="close" label={`Diminuir ${label}`} tone="ghost" onPress={() => onChange(Math.max(min, value - step))} />
        <IconButton icon="plus" label={`Aumentar ${label}`} onPress={() => onChange(Math.min(max, value + step))} />
      </View>
    </View>
  );
}

/** Aparência e metas. Outros módulos acrescentam seções pelo slot `settings.sections`. */
const SAMPLE_COVER = { bg: '#1E2633', fg: '#C8372D', shape: 'dot' as const };

export function SettingsScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const prefs = usePrefs((s) => s.prefs);
  const set = usePrefs((s) => s.set);

  return (
    <Screen glow="right" contentStyle={{ gap: 12 }}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label="Voltar" onPress={() => nav.goBack()} />
        <Text variant="display" size={38}>Ajustes</Text>
      </Reveal>

      <Reveal i={1} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">Seu nome</Text>
        <TextInput
          value={prefs.name}
          onChangeText={(name) => set({ name })}
          maxLength={24}
          accessibilityLabel="Seu nome"
          placeholderTextColor={c.faint}
          style={{ height: 52, borderRadius: 26, paddingHorizontal: 18, backgroundColor: c.surface2, color: c.text, fontWeight: '600', fontSize: 15 }}
        />
      </Reveal>

      <Reveal i={2} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">Tema</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {MODES.map((m) => {
            const on = prefs.mode === m.id;
            return (
              <PressableScale
                key={m.id}
                accessibilityState={{ selected: on }}
                // escolher um modo desfaz o tema escolhido: com tema ativo, o modo (AMOLED, Escuro...) seria ignorado
                onPress={() => set({ mode: m.id, themeId: '' })}
                style={{ width: '48.5%', borderRadius: 20, padding: 14, backgroundColor: on ? accent : c.surface2 }}
              >
                <Text variant="body" weight={800} color={on ? c.onAccent : c.text}>{m.label}</Text>
                <Text variant="small" color={on ? c.onAccent : c.dim}>{m.hint}</Text>
              </PressableScale>
            );
          })}
        </View>
      </Reveal>

      <Reveal i={3} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">Cor de destaque</Text>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          {accents.map((a) => {
            const on = prefs.accent === a;
            return (
              <PressableScale
                key={a}
                accessibilityLabel={`Cor ${a}`}
                accessibilityState={{ selected: on }}
                onPress={() => set({ accent: a })}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: a, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 2 : 0, borderColor: c.text }}
              >
                {on ? <Icon name="check" size={18} color="#0E0E0F" stroke={2.6} /> : null}
              </PressableScale>
            );
          })}
        </View>
      </Reveal>

      <Reveal i={4} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">Efeito nas capas</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {COVER_EFFECTS.map((e) => {
            const on = prefs.coverEffect === e.id;
            return (
              <PressableScale
                key={e.id}
                accessibilityLabel={`Efeito ${e.label}: ${e.hint}`}
                accessibilityState={{ selected: on }}
                onPress={() => set({ coverEffect: e.id })}
                style={{ flex: 1, alignItems: 'center', gap: 6, padding: 8, borderRadius: 16, backgroundColor: on ? accent : c.surface2 }}
              >
                <Cover cover={SAMPLE_COVER} title="Maré" author="Lume" width={56} effect={e.id} />
                <Text variant="caption" weight={800} color={on ? c.onAccent : c.text}>{e.label}</Text>
              </PressableScale>
            );
          })}
        </View>
        <Text variant="small" color="dim">{COVER_EFFECTS.find((e) => e.id === prefs.coverEffect)?.hint}. Vale para a Estante e a Coleção.</Text>
      </Reveal>

      <Reveal i={5} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">Metas</Text>
        <Stepper label="Meta diária" value={prefs.dailyGoalMin} unit="min por dia" min={5} max={240} step={5} onChange={(v) => set({ dailyGoalMin: v })} />
        <Stepper label="Meta semanal" value={prefs.weeklyGoalMin} unit="min por semana" min={30} max={1680} step={30} onChange={(v) => set({ weeklyGoalMin: v })} />
        <Stepper label="Meta anual" value={prefs.yearGoalBooks} unit="livros no ano" min={1} max={200} step={1} onChange={(v) => set({ yearGoalBooks: v })} />
      </Reveal>

      <Slot name="settings.sections" />
    </Screen>
  );
}
