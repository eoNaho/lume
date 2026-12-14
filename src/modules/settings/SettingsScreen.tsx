import { TextInput, View } from 'react-native';
import { Slot } from '@/core/Slot';
import { useT, type MessageKey } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useNav } from '@/core/routes';
import { accents, type ThemeMode } from '@/theme/tokens';
import { COVER_EFFECTS } from '@/theme/fx';
import { Cover } from '@/ui/Cover';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen, TwoUp } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { LanguageSection } from './LanguageSection';

declare module '@/core/routes' {
  interface RouteMap {
    Settings: Record<string, never>;
  }
}

const MODES: { id: ThemeMode; label?: MessageKey; hint: MessageKey }[] = [
  { id: 'amoled', hint: 'settings.mode.amoled.hint' },
  { id: 'dark', label: 'settings.mode.dark', hint: 'settings.mode.dark.hint' },
  { id: 'light', label: 'settings.mode.light', hint: 'settings.mode.light.hint' },
  { id: 'system', label: 'settings.mode.system', hint: 'settings.mode.system.hint' },
];

function Stepper({ label, value, unit, onChange, min, max, step }: { label: string; value: number; unit: string; onChange: (v: number) => void; min: number; max: number; step: number }) {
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

/** Aparência e metas. Outros módulos acrescentam seções pelo slot `settings.sections`. */
const SAMPLE_COVER = { bg: '#1E2633', fg: '#C8372D', shape: 'dot' as const };

export function SettingsScreen() {
  const nav = useNav();
  const t = useT();
  const { c, accent } = useTheme();
  const prefs = usePrefs((s) => s.prefs);
  const set = usePrefs((s) => s.set);

  return (
    <Screen glow="right" contentStyle={{ gap: 12 }}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="title">{t('settings.title')}</Text>
      </Reveal>

      <Reveal i={1} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">{t('settings.name')}</Text>
        <TextInput
          value={prefs.name}
          onChangeText={(name) => set({ name })}
          maxLength={24}
          accessibilityLabel={t('settings.name')}
          placeholderTextColor={c.faint}
          style={{ height: 52, borderRadius: 26, paddingHorizontal: 18, backgroundColor: c.surface2, color: c.text, fontWeight: '600', fontSize: 16 }}
        />
      </Reveal>

      <LanguageSection />

      <Reveal i={2} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">{t('settings.theme')}</Text>
        <TwoUp>
          {MODES.map((m) => {
            const on = prefs.mode === m.id;
            return (
              <PressableScale
                key={m.id}
                accessibilityState={{ selected: on }}
                // escolher um modo desfaz o tema escolhido: com tema ativo, o modo (AMOLED, Escuro...) seria ignorado
                onPress={() => set({ mode: m.id, themeId: '' })}
                style={{
                  borderRadius: 20,
                  padding: 14,
                  minHeight: 72,
                  backgroundColor: on ? c.text : c.surface2,
                  borderWidth: 1,
                  borderColor: on ? c.text : c.border,
                }}
              >
                <Text variant="body" weight={800} color={on ? c.bg : c.text}>{m.label ? t(m.label) : 'AMOLED'}</Text>
                <Text variant="small" color={on ? c.bg : c.dim}>{t(m.hint)}</Text>
              </PressableScale>
            );
          })}
        </TwoUp>
      </Reveal>

      <Reveal i={3} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">{t('settings.accent')}</Text>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          {accents.map((a) => {
            const on = prefs.accent === a;
            return (
              <PressableScale
                key={a}
                accessibilityLabel={t('settings.accentColor', { color: a })}
                accessibilityState={{ selected: on }}
                onPress={() => set({ accent: a })}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: a, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? c.text : c.border }}
              >
                {on ? <Icon name="check" size={18} color={c.onAccent} stroke={2.6} /> : null}
              </PressableScale>
            );
          })}
        </View>
      </Reveal>

      <Reveal i={4} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">{t('settings.coverEffect')}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {COVER_EFFECTS.map((e) => {
            const on = prefs.coverEffect === e.id;
            const name = t(`settings.coverEffect.${e.id}`);
            const hint = t(`settings.coverEffect.${e.id}.hint`);
            return (
              <PressableScale
                key={e.id}
                accessibilityLabel={t('settings.coverEffect.a11y', { name, hint })}
                accessibilityState={{ selected: on }}
                onPress={() => set({ coverEffect: e.id })}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  gap: 6,
                  padding: 8,
                  borderRadius: 16,
                  backgroundColor: on ? c.text : c.surface2,
                  borderWidth: 1,
                  borderColor: on ? c.text : c.border,
                }}
              >
                <Cover cover={SAMPLE_COVER} title="Maré" author="Lume" width={56} effect={e.id} />
                <Text variant="caption" weight={800} color={on ? c.bg : c.text}>{name}</Text>
              </PressableScale>
            );
          })}
        </View>
        <Text variant="small" color="dim">{t('settings.coverEffect.note', { hint: t(`settings.coverEffect.${prefs.coverEffect}.hint`) })}</Text>
      </Reveal>

      <Reveal i={5} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">{t('settings.goals')}</Text>
        <Stepper label={t('settings.goal.daily')} value={prefs.dailyGoalMin} unit={t('settings.goal.dailyUnit')} min={5} max={240} step={5} onChange={(v) => set({ dailyGoalMin: v })} />
        <Stepper label={t('settings.goal.weekly')} value={prefs.weeklyGoalMin} unit={t('settings.goal.weeklyUnit')} min={30} max={1680} step={30} onChange={(v) => set({ weeklyGoalMin: v })} />
        <Stepper label={t('settings.goal.yearly')} value={prefs.yearGoalBooks} unit={t('settings.goal.yearlyUnit')} min={1} max={200} step={1} onChange={(v) => set({ yearGoalBooks: v })} />
      </Reveal>

      <Slot name="settings.sections" />
    </Screen>
  );
}
