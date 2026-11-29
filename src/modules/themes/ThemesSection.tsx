import { useState } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { usePrefs } from '@/core/prefs';
import { uid } from '@/core/date';
import { docStore } from '@/data/docStore';
import { THEMES_COLLECTION, useCustomThemes } from '@/theme/custom';
import { COVER_EFFECTS, type CoverEffect } from '@/theme/fx';
import { BUILTIN_THEMES, checkTheme, derivePalette, exportTheme, isHex, parseTheme, type ThemePack } from '@/theme/packs';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

function Swatch({ pack, on, onPress, onLongPress }: { pack: ThemePack; on: boolean; onPress: () => void; onLongPress?: () => void }) {
  const p = derivePalette(pack);
  return (
    <PressableScale
      accessibilityLabel={`Tema ${pack.name}${onLongPress ? '. Segure para editar' : ''}`}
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
          style={{ flex: 1, height: 42, borderRadius: 21, paddingHorizontal: 12, backgroundColor: c.surface2, color: ok ? c.text : '#E0645A', fontFamily: fonts.sans600, fontSize: 13 }}
        />
      </View>
    </View>
  );
}

function Editor({ draft, onClose }: { draft: ThemePack | null; onClose: () => void }) {
  const { c, accent } = useTheme();
  const [t, setT] = useState<ThemePack | null>(draft);
  // reinicia ao abrir outro rascunho
  if (draft && (!t || t.id !== draft.id)) setT(draft);
  if (!draft || !t) return <Sheet open={false} onClose={onClose} title="Tema"><View /></Sheet>;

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
    <Sheet open onClose={onClose} title={exists ? 'Editar tema' : 'Novo tema'}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
        <TextInput
          value={t.name}
          onChangeText={(name) => setT({ ...t, name })}
          maxLength={32}
          placeholder="Nome do tema"
          placeholderTextColor={c.faint}
          accessibilityLabel="Nome do tema"
          style={{ height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: c.surface2, color: c.text, fontFamily: fonts.sans600, fontSize: 15 }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['dark', 'light'] as const).map((b) => (
            <PressableScale
              key={b}
              accessibilityState={{ selected: t.base === b }}
              onPress={() => setT({ ...t, base: b })}
              style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: t.base === b ? accent : c.surface2, alignItems: 'center' }}
            >
              <Text variant="body" weight={800} color={t.base === b ? c.onAccent : c.text}>{b === 'dark' ? 'Escuro' : 'Claro'}</Text>
            </PressableScale>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <ColorField label="Fundo" value={t.bg} onChange={(bg) => setT({ ...t, bg })} />
          <ColorField label="Texto" value={t.text} onChange={(text) => setT({ ...t, text })} />
        </View>
        <ColorField label="Destaque" value={t.accent} onChange={(a) => setT({ ...t, accent: a })} />

        <Text variant="caption" color="dim">Efeito nas capas</Text>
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
                <Text variant="small" weight={700} color={on ? c.onAccent : c.text}>{e.label}</Text>
              </PressableScale>
            );
          })}
        </View>

        {pal ? (
          <View style={{ borderRadius: 18, padding: 14, backgroundColor: pal.bg, borderWidth: 1, borderColor: pal.border, gap: 8 }}>
            <Text variant="headline" size={22} color={pal.text}>Prévia</Text>
            <Text variant="small" color={pal.dim}>Assim ficam o texto suave e os cartões.</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: pal.surface2 }} />
              <View style={{ paddingHorizontal: 16, height: 40, borderRadius: 20, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="small" weight={800} color={pal.onAccent}>Botão</Text>
              </View>
            </View>
          </View>
        ) : (
          <Text variant="small" color="dim">Use cores no formato #RRGGBB.</Text>
        )}
        {warnings.map((w) => (
          <Text key={w.what} variant="small" color="dim">⚠ {w.what}: contraste {w.ratio} (o ideal é {w.min} ou mais).</Text>
        ))}

        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button label="Salvar e usar" variant="accent" onPress={() => void save(true)} />
          <Button label="Só salvar" onPress={() => void save(false)} />
          {exists ? (
            <Button
              label="Excluir"
              variant="ghost"
              onPress={() =>
                Alert.alert('Excluir tema?', t.name, [
                  { text: 'Cancelar', style: 'cancel' },
                  {
                    text: 'Excluir',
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
      Alert.alert('Não deu para importar', e instanceof Error ? e.message : String(e));
    }
  };

  const doExport = async () => {
    if (!current) return;
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhar não está disponível neste aparelho.');
      const name = current.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'tema';
      const file = new File(Paths.cache, `${name}.lumetheme.json`);
      file.create({ overwrite: true });
      file.write(exportTheme(current));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: `Tema ${current.name}`, UTI: 'public.json' });
    } catch (e) {
      Alert.alert('Não deu para exportar', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Reveal i={2} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">Temas prontos e seus</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 2 }}>
        {BUILTIN_THEMES.map((p) => (
          <Swatch
            key={p.id}
            pack={p}
            on={themeId === p.id}
            onPress={() => apply(p)}
            onLongPress={() => setDraft({ ...p, id: uid('th'), name: `${p.name} (cópia)` })}
          />
        ))}
        {custom.map((p) => (
          <Swatch key={p.id} pack={p} on={themeId === p.id} onPress={() => apply(p)} onLongPress={() => setDraft(p)} />
        ))}
      </ScrollView>
      <Text variant="small" color="dim">
        {current ? `Usando "${current.name}". ` : 'Sem tema: valem o modo e a cor de destaque acima. '}
        Segure um tema para editar (nos prontos, vira uma cópia sua).
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button
          label="Novo tema"
          onPress={() => setDraft({ id: uid('th'), name: 'Meu tema', base: 'dark', bg: c.bg, text: c.text, accent: '#C8372D', coverEffect: 'vhs' })}
        />
        <Button label="Importar" onPress={() => void doImport()} />
        {current ? <Button label="Exportar" onPress={() => void doExport()} /> : null}
        {current ? <Button label="Sem tema" variant="ghost" onPress={() => apply(null)} /> : null}
      </View>
      <Editor draft={draft} onClose={() => setDraft(null)} />
    </Reveal>
  );
}
