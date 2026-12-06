import { useMemo } from 'react';
import { Switch, View } from 'react-native';
import { useT, type MessageKey, type Translate } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import {
  AUTO_COLLECTION_KINDS,
  normalizeAutoCollectionRules,
  type AutoCollection,
  type AutoCollectionKind,
} from '@/domain/autoCollections';
import { useTheme } from '@/theme/useTheme';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const KIND_KEY: Record<AutoCollectionKind, MessageKey> = {
  series: 'collections.auto.kind.series',
  genre: 'collections.auto.kind.genre',
  author: 'collections.auto.kind.author',
  tag: 'collections.auto.kind.tag',
  format: 'collections.auto.kind.format',
  language: 'collections.auto.kind.language',
  year: 'collections.auto.kind.year',
};

const FORMAT_KEY: Record<string, MessageKey> = {
  epub: 'collections.auto.format.epub',
  pdf: 'collections.auto.format.pdf',
  cbz: 'collections.auto.format.cbz',
  txt: 'collections.auto.format.txt',
  audio: 'collections.auto.format.audio',
};

const LANG_KEY: Record<string, MessageKey> = {
  pt: 'collections.auto.lang.pt',
  en: 'collections.auto.lang.en',
  es: 'collections.auto.lang.es',
  fr: 'collections.auto.lang.fr',
  de: 'collections.auto.lang.de',
  it: 'collections.auto.lang.it',
  ja: 'collections.auto.lang.ja',
};

export function autoKindLabel(t: Translate, kind: AutoCollectionKind) {
  return t(KIND_KEY[kind]);
}

export function autoCollectionLabel(t: Translate, col: Pick<AutoCollection, 'kind' | 'key' | 'name'>) {
  if (col.kind === 'format') {
    const key = FORMAT_KEY[col.key];
    return key ? t(key) : col.name.toUpperCase();
  }
  if (col.kind === 'language') {
    const key = LANG_KEY[col.key];
    return key ? t(key) : col.key.toUpperCase();
  }
  return col.name;
}

export function AutoCollectionRulesList() {
  const t = useT();
  const { c } = useTheme();
  const rawRules = usePrefs((s) => s.prefs.autoCollections);
  const rules = useMemo(() => normalizeAutoCollectionRules(rawRules), [rawRules]);
  const set = usePrefs((s) => s.set);
  return (
    <View style={{ backgroundColor: c.surface2, borderRadius: 20, overflow: 'hidden' }}>
      {AUTO_COLLECTION_KINDS.map((kind, i) => (
        <View
          key={kind}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            borderTopWidth: i ? 1 : 0,
            borderColor: c.border,
          }}
        >
          <Text variant="body" weight={700} style={{ flex: 1 }}>{autoKindLabel(t, kind)}</Text>
          <Switch
            value={rules[kind]}
            onValueChange={(on) => set({ autoCollections: { ...rules, [kind]: on } })}
            accessibilityLabel={autoKindLabel(t, kind)}
          />
        </View>
      ))}
    </View>
  );
}

/** Ajustes: quais metadados viram coleção automática. */
export function AutoCollectionsSection() {
  const t = useT();
  return (
    <Reveal i={4} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('collections.auto.settingsTitle')}</Text>
      <Text variant="small" color="dim">{t('collections.auto.settingsHint')}</Text>
      <AutoCollectionRulesList />
    </Reveal>
  );
}
