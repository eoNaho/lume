import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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

const HIDDEN = 520;
/** Só aqui, no leitor, a pessoa escolhe a família do texto. O resto do app usa a fonte padrão do sistema. */
const FAMILIES = [
  { id: 'sans', label: 'Padrão', sample: { fontWeight: '700' } },
  { id: 'serif', label: 'Serifa', sample: { fontFamily: SERIF } },
  { id: 'mono', label: 'Mono', sample: { fontFamily: MONO } },
] as const;

export const READER_MIN_SIZE = 12;
export const READER_MAX_SIZE = 34;

interface Props {
  open: boolean;
  onClose: () => void;
}

/** Painel que sobe de baixo com fonte, tamanho e tema de leitura. Tudo grava nas preferências. */
export function SettingsSheet({ open, onClose }: Props) {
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

  return (
    <>
      {open ? <Pressable accessibilityLabel="Fechar ajustes" onPress={onClose} style={StyleSheet.absoluteFill} /> : null}
      <Animated.View
        pointerEvents={open ? 'auto' : 'none'}
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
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
        <Pressable onPress={onClose} accessibilityLabel="Fechar ajustes" style={{ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 20 }}>
          <View style={{ width: 40, height: 4, borderRadius: 4, backgroundColor: c.surface3 }} />
        </Pressable>

        <Text variant="label" color="faint" style={{ marginTop: 6 }}>Fonte</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {FAMILIES.map((f) => {
            const on = prefs.readerFont === f.id;
            return (
              <PressableScale
                key={f.id}
                accessibilityState={{ selected: on }}
                onPress={() => set({ readerFont: f.id })}
                style={{ flex: 1, height: 62, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? c.text : c.surface3 }}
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

        <Text variant="label" color="faint" style={{ marginTop: 18 }}>Tema</Text>
        <View style={{ flexDirection: 'row', gap: 14, marginTop: 10 }}>
          {readerThemes.map((t, i) => {
            const on = prefs.readerTheme === i;
            return (
              <PressableScale
                key={t.id}
                accessibilityLabel={`Tema ${t.name}`}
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
      </Animated.View>
    </>
  );
}
