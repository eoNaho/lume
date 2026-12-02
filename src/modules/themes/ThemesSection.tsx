import { useState } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { uid } from '@/core/date';
import { docStore } from '@/data/docStore';
import { THEMES_COLLECTION, useCustomThemes } from '@/theme/custom';
import { COVER_EFFECTS, type CoverEffect } from '@/theme/fx';
import { BUILTIN_THEMES, checkTheme, derivePalette, exportTheme, isHex, parseTheme, type ThemePack } from '@/theme/packs';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

function Swatch({ pack, on, onPress, onLongPress }: { pack: ThemePack; on: boolean; onPress: () => void; onLongPress?: () => void }) {
  const tr = useT();
  const p = derivePalette(pack);
  return (
    <PressableScale
      accessibilityLabel={tr(onLongPress ? 'themes.a11y.themeEdit' : 'themes.a11y.theme', { name: pack.name })}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={{ width: 116, borderRadius: 18, padding: 10, backgroundColor: p.bg, borderWidth: 2, borderColor: on ? pack.accent : p.border, gap: 8 }}
    >
      <View style={{ flexDirection: 'row', gap: 4 }}>
        <View style={{ flex: 1, height: 34, borderRadius: 8, backgroundColor: p.surface2 }} />
        <View style={{ width: 22, height: 34, borderRadius: 8, backgroundColor: pack.accent }} />
      </View>
      <Text numberOfLines={1} variant="caption" weight={800} color={p.text}>{pack.name}</Text>
    </PressableScale>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const { c } = useTheme();
  const ok = isHex(value);
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text variant="caption" color="dim">{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: ok ? value : 'transparent', borderWidth: 1, borderColor: c.surface3 }} />
        <TextInput
          value={value}
          onChangeText={(v) => onChange(v.startsWith('#') ? v.toUpperCase() : `#${v.toUpperCase()}`)}
          maxLength={7}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={label}
          style={{ flex: 1, height: 42, borderRadius: 21, paddingHorizontal: 12, backgroundColor: c.surface2, color: ok ? c.text : c.dim, fontWeight: '600', fontSize: 13 }}
        />
      </View>
    </View>
  );
}

function Editor({ draft, onClose }: { draft: ThemePack | null; onClose: () => void }) {
  const tr = useT();
  const { c, accent } = useTheme();
  const [t, setT] = useState<ThemePack | null>(draft);
  // reinicia ao abrir outro rascunho
  if (draft && (!t || t.id !== draft.id)) setT(draft);
  if (!draft || !t) return <Sheet open={false} onClose={onClose} title={tr('themes.title')}><View /></Sheet>;

  const valid = isHex(t.bg) && isHex(t.text) && isHex(t.accent) && t.name.trim().length > 0;
  const warnings = valid ? checkTheme(t) : [];
  const pal = valid ? derivePalette(t) : null;
  const exists = useCustomThemes.getState().list.some((x) => x.id === t.id);

  const save = async (apply: boolean) => {
    if (!valid) return;
    await docStore.put(THEMES_COLLECTION, { ...t, name: t.name.trim() });
    if (apply) usePrefs.getState().set({ themeId: t.id, ...(t.coverEffect ? { coverEffect: t.coverEffect } : {}) });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={tr(exists ? 'themes.edit' : 'themes.new')}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        <TextInput
          value={t.name}
          onChangeText={(name) => setT({ ...t, name })}
          maxLength={32}
          placeholder={tr('themes.name')}
          placeholderTextColor={c.faint}
          accessibilityLabel={tr('themes.name')}
          style={{ height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: c.surface2, color: c.text, fontWeight: '600', fontSize: 15 }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['dark', 'light'] as const).map((b) => (
            <PressableScale
              key={b}
              accessibilityState={{ selected: t.base === b }}
              onPress={() => setT({ ...t, base: b })}
              style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: t.base === b ? accent : c.surface2, alignItems: 'center' }}
            >
              <Text variant="body" weight={800} color={t.base === b ? c.onAccent : c.text}>{tr(b === 'dark' ? 'themes.base.dark' : 'themes.base.light')}</Text>
            </PressableScale>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <ColorField label={tr('themes.color.bg')} value={t.bg} onChange={(bg) => setT({ ...t, bg })} />
          <ColorField label={tr('themes.color.text')} value={t.text} onChange={(text) => setT({ ...t, text })} />
        </View>
        <ColorField label={tr('themes.color.accent')} value={t.accent} onChange={(a) => setT({ ...t, accent: a })} />

        <Text variant="caption" color="dim">{tr('settings.coverEffect')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {COVER_EFFECTS.map((e) => {
            const on = (t.coverEffect ?? 'none') === e.id;
            return (
              <PressableScale
                key={e.id}
                accessibilityState={{ selected: on }}
                onPress={() => setT({ ...t, coverEffect: e.id as CoverEffect })}
                style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: on ? accent : c.surface2 }}
              >
                <Text variant="small" weight={700} color={on ? c.onAccent : c.text}>{tr(`settings.coverEffect.${e.id}`)}</Text>
              </PressableScale>
            );
          })}
        </View>

        {pal ? (
          <View style={{ borderRadius: 18, padding: 14, backgroundColor: pal.bg, borderWidth: 1, borderColor: pal.border, gap: 8 }}>
            <Text variant="headline" size={22} color={pal.text}>{tr('themes.preview')}</Text>
            <Text variant="small" color={pal.dim}>{tr('themes.preview.hint')}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: pal.surface2 }} />
              <View style={{ paddingHorizontal: 16, height: 40, borderRadius: 20, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="small" weight={800} color={pal.onAccent}>{tr('themes.preview.button')}</Text>
              </View>
            </View>
          </View>
        ) : (
          <Text variant="small" color="dim">{tr('themes.hexHint')}</Text>
        )}
        {warnings.map((w) => (
          <Text key={w.what} variant="small" color="dim">⚠ {tr('themes.contrast.warning', { what: tr(({ 'Texto sobre o fundo': 'themes.contrast.textOnBg', 'Texto suave sobre o fundo': 'themes.contrast.dimOnBg', 'Texto sobre os cartões': 'themes.contrast.textOnCard', 'Destaque sobre o fundo': 'themes.contrast.accentOnBg', 'Texto dos botões de destaque': 'themes.contrast.accentText' } as const)[w.what as 'Texto sobre o fundo'] ?? 'themes.contrast.textOnBg'), ratio: w.ratio, min: w.min })}</Text>
        ))}

        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button label={tr('themes.saveAndUse')} variant="accent" onPress={() => void save(true)} />
          <Button label={tr('themes.saveOnly')} onPress={() => void save(false)} />
          {exists ? (
            <Button
              label={tr('common.delete')}
              variant="ghost"
              onPress={() =>
                Alert.alert(tr('themes.delete.title'), t.name, [
                  { text: tr('common.cancel'), style: 'cancel' },
                  {
                    text: tr('common.delete'),
                    style: 'destructive',
                    onPress: async () => {
                      if (usePrefs.getState().prefs.themeId === t.id) usePrefs.getState().set({ themeId: '' });
                      await docStore.remove(THEMES_COLLECTION, t.id);
                      onClose();
                    },
                  },
                ])
              }
            />
          ) : null}
        </View>
      </ScrollView>
    </Sheet>
  );
}

/** Seção "Temas" dos Ajustes (slot `settings.sections`). */
export function ThemesSection() {
  const tr = useT();
  const themeId = usePrefs((s) => s.prefs.themeId);
  const custom = useCustomThemes((s) => s.list);
  const { c } = useTheme();
  const [draft, setDraft] = useState<ThemePack | null>(null);
  const current = [...BUILTIN_THEMES, ...custom].find((x) => x.id === themeId);

  const apply = (p: ThemePack | null) => usePrefs.getState().set({ themeId: p?.id ?? '', ...(p?.coverEffect ? { coverEffect: p.coverEffect } : {}) });

  const doImport = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
      if (res.canceled || !res.assets?.[0]) return;
      const parsed = parseTheme(await new File(res.assets[0].uri).text());
      const pack: ThemePack = { ...parsed, id: uid('th') };
      await docStore.put(THEMES_COLLECTION, pack);
      apply(pack);
    } catch (e) {
      Alert.alert(tr('themes.importError'), e instanceof Error ? e.message : String(e));
    }
  };

  const doExport = async () => {
    if (!current) return;
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error(tr('themes.shareUnavailable'));
      const name = current.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'tema';
      const file = new File(Paths.cache, `${name}.lumetheme.json`);
      file.create({ overwrite: true });
      file.write(exportTheme(current));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: tr('themes.shareTitle', { name: current.name }), UTI: 'public.json' });
    } catch (e) {
      Alert.alert(tr('themes.exportError'), e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Reveal i={2} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{tr('themes.sectionTitle')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 2 }}>
        {BUILTIN_THEMES.map((p) => (
          <Swatch
            key={p.id}
            pack={p}
            on={themeId === p.id}
            onPress={() => apply(p)}
            onLongPress={() => setDraft({ ...p, id: uid('th'), name: tr('themes.copyName', { name: p.name }) })}
          />
        ))}
        {custom.map((p) => (
          <Swatch key={p.id} pack={p} on={themeId === p.id} onPress={() => apply(p)} onLongPress={() => setDraft(p)} />
        ))}
      </ScrollView>
      <Text variant="small" color="dim">
        {current ? tr('themes.using', { name: current.name }) : tr('themes.noneActive')}
        {' '}{tr('themes.hint')}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button
          label={tr('themes.new')}
          onPress={() => setDraft({ id: uid('th'), name: tr('themes.defaultName'), base: 'dark', bg: c.bg, text: c.text, accent: '#C8372D', coverEffect: 'vhs' })}
        />
        <Button label={tr('themes.import')} onPress={() => void doImport()} />
        {current ? <Button label={tr('themes.export')} onPress={() => void doExport()} /> : null}
        {current ? <Button label={tr('themes.clear')} variant="ghost" onPress={() => apply(null)} /> : null}
      </View>
      <Editor draft={draft} onClose={() => setDraft(null)} />
    </Reveal>
  );
}
