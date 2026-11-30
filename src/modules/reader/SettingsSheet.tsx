import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePrefs } from '@/core/prefs';
import { readerThemes } from '@/theme/tokens';
import { MONO, SERIF } from '@/ui/fontFamilies';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { ProgressBar } from '@/ui/Progress';
import { Text } from '@/ui/Text';
import type { BookFormat } from '@/domain/types';

const HIDDEN = 1500;
/** Só aqui, no leitor, a pessoa escolhe a família do texto. O resto do app usa a fonte padrão do sistema. */
const FAMILIES = [
  { id: 'sans', label: 'Padrão', sample: { fontWeight: '700' } },
  { id: 'serif', label: 'Serifa', sample: { fontFamily: SERIF } },
  { id: 'mono', label: 'Mono', sample: { fontFamily: MONO } },
  { id: 'literata', label: 'Literata', sample: { fontFamily: SERIF } },
  { id: 'atkinson', label: 'Atkinson Hyperlegible', sample: { fontWeight: '700' } },
] as const;

export const READER_MIN_SIZE = 12;
export const READER_MAX_SIZE = 34;

interface Props {
  open: boolean;
  onClose: () => void;
  format: BookFormat;
}

/** Painel que sobe de baixo com fonte, tamanho e tema de leitura. Tudo grava nas preferências. */
export function SettingsSheet({ open, onClose, format }: Props) {
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const prefs = usePrefs((s) => s.prefs);
  const set = usePrefs((s) => s.set);
  const y = useSharedValue(HIDDEN);

  useEffect(() => {
    y.value = withTiming(open ? 0 : HIDDEN, {
      duration: open ? 300 : 220,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      reduceMotion: ReduceMotion.System,
    });
  }, [open, y]);

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const sizePct = (prefs.readerSize - READER_MIN_SIZE) / (READER_MAX_SIZE - READER_MIN_SIZE);
  const reflows = format === 'epub' || format === 'txt';

  return (
    <>
      {open ? <Pressable accessibilityLabel="Fechar ajustes" onPress={onClose} style={StyleSheet.absoluteFill} /> : null}
      <Animated.View
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            maxHeight: '85%',
            backgroundColor: c.surface2,
            borderTopLeftRadius: 30,
            borderTopRightRadius: 30,
            borderWidth: 1,
            borderBottomWidth: 0,
            borderColor: c.border,
            paddingHorizontal: 22,
            paddingTop: 14,
            paddingBottom: insets.bottom + 24,
          },
          sheet,
        ]}
      >
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fechar ajustes" style={{ minWidth: 44, minHeight: 44, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 20 }}>
          <View style={{ width: 40, height: 4, borderRadius: 4, backgroundColor: c.surface3 }} />
        </Pressable>

        <ScrollView keyboardShouldPersistTaps="handled">
        {reflows ? <>
        <Text variant="label" color="faint" style={{ marginTop: 6 }}>Fonte</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {FAMILIES.map((f) => {
            const on = prefs.readerFont === f.id;
            return (
              <PressableScale
                key={f.id}
                accessibilityRole="button"
                accessibilityLabel={f.label}
                accessibilityState={{ selected: on }}
                onPress={() => set({ readerFont: f.id })}
                style={{ minHeight: 62, minWidth: 76, padding: 8, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? c.text : c.surface3 }}
              >
                <Text style={[{ fontSize: 21, color: on ? c.bg : c.text }, f.sample]}>Aa</Text>
                <Text variant="caption" color={on ? c.bg : c.text}>{f.label}</Text>
              </PressableScale>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 }}>
          <IconButton icon="close" label="Diminuir fonte" size={44} onPress={() => set({ readerSize: Math.max(READER_MIN_SIZE, prefs.readerSize - 1) })} />
          <View style={{ flex: 1, gap: 6 }}>
            <ProgressBar value={sizePct} height={4} delay={0} color={accent} />
            <Text variant="caption" color="dim" align="center">Tamanho {prefs.readerSize}</Text>
          </View>
          <IconButton icon="plus" label="Aumentar fonte" size={44} onPress={() => set({ readerSize: Math.min(READER_MAX_SIZE, prefs.readerSize + 1) })} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
          <IconButton icon="close" label="Diminuir entrelinha" size={44} onPress={() => set({ readerLineSpacing: Math.max(1.2, Math.round((prefs.readerLineSpacing - 0.1) * 100) / 100) })} />
          <Text variant="caption" color="dim" align="center" style={{ flex: 1 }}>Entrelinha {prefs.readerLineSpacing.toLocaleString('pt-BR')}</Text>
          <IconButton icon="plus" label="Aumentar entrelinha" size={44} onPress={() => set({ readerLineSpacing: Math.min(2.4, Math.round((prefs.readerLineSpacing + 0.1) * 100) / 100) })} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
          <Text variant="small" style={{ flex: 1 }}>Texto justificado</Text>
          <Switch accessibilityLabel="Texto justificado" value={prefs.readerJustify} onValueChange={(readerJustify) => set({ readerJustify })} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
          <Text variant="small" style={{ flex: 1 }}>Hifenização</Text>
          <Switch accessibilityLabel="Hifenização" value={prefs.readerHyphenate} onValueChange={(readerHyphenate) => set({ readerHyphenate })} />
        </View>
        </> : null}
        <Text variant="label" color="faint" style={{ marginTop: 18 }}>Tema</Text>
        <View style={{ flexDirection: 'row', gap: 14, marginTop: 10 }}>
          {readerThemes.map((t, i) => {
            const on = prefs.readerTheme === i;
            return (
              <PressableScale
                key={t.id}
                accessibilityLabel={`Tema ${t.name}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => set({ readerTheme: i })}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: t.bg,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? accent : c.surface3,
                }}
              />
            );
          })}
        </View>

        <Text variant="label" color="faint" style={{ marginTop: 18 }}>Escurecer</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
          <IconButton icon="close" label="Escurecer menos" size={44} onPress={() => set({ readerDim: Math.max(0, Math.round((prefs.readerDim - 0.1) * 10) / 10) })} />
          <View style={{ flex: 1, gap: 6 }}>
            <ProgressBar value={prefs.readerDim / 0.6} height={4} delay={0} color={accent} />
            <Text variant="caption" color="dim" align="center">{prefs.readerDim === 0 ? 'Sem escurecer' : `${Math.round((prefs.readerDim / 0.6) * 100)}%`}</Text>
          </View>
          <IconButton icon="plus" label="Escurecer mais" size={44} onPress={() => set({ readerDim: Math.min(0.6, Math.round((prefs.readerDim + 0.1) * 10) / 10) })} />
        </View>
        </ScrollView>
      </Animated.View>
    </>
  );
}
