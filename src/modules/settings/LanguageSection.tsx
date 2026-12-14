import { View } from 'react-native';
import { LOCALES, LOCALE_LABEL, useLocale, useT, type LocalePref } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, TwoUp } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const OPTIONS: LocalePref[] = ['system', ...LOCALES];

/** Seção "Idioma" dos Ajustes. Troca o texto do app na hora, sem reiniciar. */
export function LanguageSection() {
  const { c } = useTheme();
  const t = useT();
  const locale = useLocale();
  const pref = usePrefs((s) => s.prefs.locale);
  const set = usePrefs((s) => s.set);

  return (
    <Reveal i={2} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('common.language')}</Text>
      <TwoUp>
        {OPTIONS.map((option) => {
          const on = (pref ?? 'system') === option;
          const name = option === 'system' ? t('common.language.system') : LOCALE_LABEL[option];
          return (
            <PressableScale
              key={option}
              accessibilityLabel={option === 'system' ? t('common.language.system') : name}
              accessibilityState={{ selected: on }}
              onPress={() => set({ locale: option })}
              style={{
                minHeight: 52,
                borderRadius: 20,
                padding: 14,
                backgroundColor: on ? c.text : c.surface2,
                borderWidth: 1,
                borderColor: on ? c.text : c.border,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Text variant="body" weight={800} color={on ? c.bg : c.text} style={{ flex: 1 }}>{name}</Text>
              {on ? <Icon name="check" size={16} color={c.bg} stroke={2.6} /> : null}
            </PressableScale>
          );
        })}
      </TwoUp>
      <Text variant="small" color="dim">
        {t('common.language.using', { name: LOCALE_LABEL[locale] })}. {t('common.language.hint')}
      </Text>
    </Reveal>
  );
}
