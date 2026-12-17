import { Fragment, type ComponentType } from 'react';
import { View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { registry } from '@/core/registry';
import { SETTINGS_GROUPS, type SettingsGroup } from '@/core/module';
import { useT, type MessageKey } from '@/core/i18n';
import { useNav, type RouteMap } from '@/core/routes';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

declare module '@/core/routes' {
  interface RouteMap {
    SettingsGroup: { group: SettingsGroup };
  }
}

/** Seções que os módulos encaixaram em `settings.sections` para este grupo, na ordem delas. */
export function sectionsOf(group: SettingsGroup) {
  return registry.slot('settings.sections').filter((s) => s.group === group);
}

function Sections({ group }: { group: SettingsGroup }) {
  return (
    <>
      {sectionsOf(group).map((s, i) => {
        const C = s.component as ComponentType;
        return <Fragment key={`${group}-${i}`}><C /></Fragment>;
      })}
    </>
  );
}

/** Seções do grupo `appearance`: ficam direto na tela de Ajustes. */
export function AppearanceSections() {
  return <Sections group="appearance" />;
}

/** Atalhos para os outros grupos; some o grupo que nenhum módulo ligado preenche. */
export function GroupLinks() {
  const t = useT();
  const nav = useNav();
  const { c } = useTheme();
  const groups = SETTINGS_GROUPS.filter((g) => g !== 'appearance' && sectionsOf(g).length > 0);
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      {groups.map((group, i) => (
        <Reveal key={group} i={i}>
          <PressableScale
            accessibilityRole="button"
            onPress={() => nav.navigate('SettingsGroup', { group })}
            style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: c.surface2 }}
          >
            <View style={{ flex: 1 }}>
              <Text variant="body" weight={700}>{t(`settings.group.${group}` as MessageKey)}</Text>
              <Text variant="small" color="dim">{t(`settings.group.${group}.hint` as MessageKey)}</Text>
            </View>
            <Icon name="chevronRight" size={18} color={c.dim} />
          </PressableScale>
        </Reveal>
      ))}
    </View>
  );
}

export function SettingsGroupScreen() {
  const t = useT();
  const nav = useNav();
  const { group } = useRoute<RouteProp<RouteMap, 'SettingsGroup'>>().params;
  return (
    <Screen glow="right" contentStyle={{ gap: 12 }}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="title">{t(`settings.group.${group}` as MessageKey)}</Text>
      </Reveal>
      <Sections group={group} />
    </Screen>
  );
}
