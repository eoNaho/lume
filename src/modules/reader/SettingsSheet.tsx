import { ScrollView, Switch, View } from 'react-native';
import { usePrefs } from '@/core/prefs';
import { readerThemes } from '@/theme/tokens';
import { MONO, SERIF } from '@/ui/fontFamilies';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { ProgressBar } from '@/ui/Progress';
import { Text } from '@/ui/Text';
import { Sheet } from '@/ui/Sheet';
import type { BookFormat } from '@/domain/types';

/** Só aqui, no leitor, a pessoa escolhe a família do texto. O resto do app usa a fonte padrão do sistema. */
const FAMILIES = [
  { id: 'sans', label: 'Padrão', sample: { fontWeight: '700' as const } },
  { id: 'serif', label: 'Serifa', sample: { fontFamily: SERIF } },
  { id: 'palatino', label: 'Palatino', sample: { fontFamily: SERIF } },
  { id: 'news', label: 'Jornal', sample: { fontFamily: SERIF } },
  { id: 'mono', label: 'Mono', sample: { fontFamily: MONO } },
  { id: 'literata', label: 'Literata', sample: { fontFamily: SERIF } },
  { id: 'atkinson', label: 'Atkinson Hyperlegible', sample: { fontWeight: '700' as const } },
] as const;

export const READER_MIN_SIZE = 12;
export const READER_MAX_SIZE = 42;
export const READER_MIN_MARGIN = 12;
export const READER_MAX_MARGIN = 48;
export const READER_MIN_ZOOM = 0.8;
export const READER_MAX_ZOOM = 2.5;

interface Props {
  open: boolean;
  onClose: () => void;
  format: BookFormat;
}

function step(value: number, delta: number, min: number, max: number, digits = 1) {
  const next = Math.round((value + delta) * 10 ** digits) / 10 ** digits;
  return Math.min(max, Math.max(min, next));
}

/** Painel que sobe de baixo com fonte, tamanho, zoom e tema de leitura. Tudo grava nas preferências. */
export function SettingsSheet({ open, onClose, format }: Props) {
  const { c, accent } = useTheme();
  const prefs = usePrefs((s) => s.prefs);
  const set = usePrefs((s) => s.set);
  const sizePct = (prefs.readerSize - READER_MIN_SIZE) / (READER_MAX_SIZE - READER_MIN_SIZE);
  const marginPct = (prefs.readerMargin - READER_MIN_MARGIN) / (READER_MAX_MARGIN - READER_MIN_MARGIN);
  const zoomPct = (prefs.readerPdfZoom - READER_MIN_ZOOM) / (READER_MAX_ZOOM - READER_MIN_ZOOM);
  const reflows = format === 'epub' || format === 'txt';
  const pdf = format === 'pdf';

  return (
    <Sheet open={open} title="Ajustes de leitura" onClose={onClose}>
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
          <IconButton icon="close" label="Diminuir fonte" size={44} onPress={() => set({ readerSize: step(prefs.readerSize, -1, READER_MIN_SIZE, READER_MAX_SIZE, 0) })} />
          <View style={{ flex: 1, gap: 6 }}>
            <ProgressBar value={sizePct} height={4} delay={0} color={accent} />
            <Text variant="caption" color="dim" align="center">Tamanho {prefs.readerSize}</Text>
          </View>
          <IconButton icon="plus" label="Aumentar fonte" size={44} onPress={() => set({ readerSize: step(prefs.readerSize, 1, READER_MIN_SIZE, READER_MAX_SIZE, 0) })} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
          <IconButton icon="close" label="Diminuir entrelinha" size={44} onPress={() => set({ readerLineSpacing: step(prefs.readerLineSpacing, -0.1, 1.2, 2.4) })} />
          <Text variant="caption" color="dim" align="center" style={{ flex: 1 }}>Entrelinha {prefs.readerLineSpacing.toLocaleString('pt-BR')}</Text>
          <IconButton icon="plus" label="Aumentar entrelinha" size={44} onPress={() => set({ readerLineSpacing: step(prefs.readerLineSpacing, 0.1, 1.2, 2.4) })} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
          <IconButton icon="close" label="Diminuir margem" size={44} onPress={() => set({ readerMargin: step(prefs.readerMargin, -4, READER_MIN_MARGIN, READER_MAX_MARGIN, 0) })} />
          <View style={{ flex: 1, gap: 6 }}>
            <ProgressBar value={marginPct} height={4} delay={0} color={accent} />
            <Text variant="caption" color="dim" align="center">Margem {prefs.readerMargin}</Text>
          </View>
          <IconButton icon="plus" label="Aumentar margem" size={44} onPress={() => set({ readerMargin: step(prefs.readerMargin, 4, READER_MIN_MARGIN, READER_MAX_MARGIN, 0) })} />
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

        {pdf ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 }}>
            <IconButton icon="close" label="Diminuir zoom" size={44} onPress={() => set({ readerPdfZoom: step(prefs.readerPdfZoom, -0.1, READER_MIN_ZOOM, READER_MAX_ZOOM) })} />
            <View style={{ flex: 1, gap: 6 }}>
              <ProgressBar value={zoomPct} height={4} delay={0} color={accent} />
              <Text variant="caption" color="dim" align="center">Zoom {Math.round(prefs.readerPdfZoom * 100)}%</Text>
            </View>
            <IconButton icon="plus" label="Aumentar zoom" size={44} onPress={() => set({ readerPdfZoom: step(prefs.readerPdfZoom, 0.1, READER_MIN_ZOOM, READER_MAX_ZOOM) })} />
          </View>
        ) : null}

        <Text variant="label" color="faint" style={{ marginTop: 18 }}>Tema</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 }}>
          {readerThemes.map((t, i) => {
            const on = prefs.readerTheme === i;
            return (
              <PressableScale
                key={t.id}
                accessibilityLabel={`Tema ${t.name}`}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => set({ readerTheme: i })}
                style={{ width: 56, alignItems: 'center', gap: 4 }}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: t.bg,
                    borderWidth: on ? 2 : 1,
                    borderColor: on ? accent : c.surface3,
                  }}
                />
                <Text variant="caption" color={on ? 'text' : 'dim'} numberOfLines={1}>{t.name}</Text>
              </PressableScale>
            );
          })}
        </View>

        <Text variant="label" color="faint" style={{ marginTop: 18 }}>Escurecer</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
          <IconButton icon="close" label="Escurecer menos" size={44} onPress={() => set({ readerDim: step(prefs.readerDim, -0.1, 0, 0.6) })} />
          <View style={{ flex: 1, gap: 6 }}>
            <ProgressBar value={prefs.readerDim / 0.6} height={4} delay={0} color={accent} />
            <Text variant="caption" color="dim" align="center">{prefs.readerDim === 0 ? 'Sem escurecer' : `${Math.round((prefs.readerDim / 0.6) * 100)}%`}</Text>
          </View>
          <IconButton icon="plus" label="Escurecer mais" size={44} onPress={() => set({ readerDim: step(prefs.readerDim, 0.1, 0, 0.6) })} />
        </View>
      </ScrollView>
    </Sheet>
  );
}
