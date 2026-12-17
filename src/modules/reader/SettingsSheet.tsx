import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Switch, View } from 'react-native';
import * as Brightness from 'expo-brightness';
import { formatNumber, useLocale, useT } from '@/core/i18n';
import { readerThemes } from '@/theme/tokens';
import { MONO, SERIF } from '@/ui/fontFamilies';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { ProgressBar } from '@/ui/Progress';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { Sheet } from '@/ui/Sheet';
import type { BookFormat } from '@/domain/types';
import { useReaderPrefs } from './useReaderPrefs';

/** Só aqui, no leitor, a pessoa escolhe a família do texto. O resto do app usa a fonte padrão do sistema. */
const FAMILIES = [
  { id: 'sans', labelKey: 'reader.settings.font.sans', sample: { fontWeight: '700' as const } },
  { id: 'serif', labelKey: 'reader.settings.font.serif', sample: { fontFamily: SERIF } },
  { id: 'palatino', labelKey: 'reader.settings.font.palatino', sample: { fontFamily: SERIF } },
  { id: 'news', labelKey: 'reader.settings.font.news', sample: { fontFamily: SERIF } },
  { id: 'mono', labelKey: 'reader.settings.font.mono', sample: { fontFamily: MONO } },
  { id: 'literata', labelKey: 'reader.settings.font.literata', sample: { fontFamily: SERIF } },
  { id: 'atkinson', labelKey: 'reader.settings.font.atkinson', sample: { fontWeight: '700' as const } },
] as const;

const ORIENTATIONS = [
  ['default', 'reader.orientation.auto'],
  ['portrait', 'reader.orientation.portrait'],
  ['landscape', 'reader.orientation.landscape'],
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
  /** Livro aberto: os ajustes "só neste livro" ficam guardados nele. */
  bookId: string;
  format: BookFormat;
}

function step(value: number, delta: number, min: number, max: number, digits = 1) {
  const next = Math.round((value + delta) * 10 ** digits) / 10 ** digits;
  return Math.min(max, Math.max(min, next));
}

/** Painel que sobe de baixo com fonte, tamanho, zoom e tema de leitura. Tudo grava nas preferências. */
export function SettingsSheet({ open, onClose, bookId, format }: Props) {
  const t = useT();
  const locale = useLocale();
  const { c, accent } = useTheme();
  const { prefs, set, perBook, setPerBook } = useReaderPrefs(bookId);
  const [brightness, setBrightness] = useState<number | null>(null);
  const brightnessQueue = useRef<Promise<void>>(Promise.resolve());
  const brightnessChanged = useRef(false);
  useEffect(() => {
    let active = true;
    let original: number | undefined;
    let system = false;
    brightnessQueue.current = (async () => {
      if (!(await Brightness.isAvailableAsync())) return;
      original = await Brightness.getBrightnessAsync();
      if (Platform.OS === 'android') system = await Brightness.isUsingSystemBrightnessAsync();
      if (active) setBrightness(original);
    })().catch(() => {});
    return () => {
      active = false;
      brightnessQueue.current = brightnessQueue.current.then(async () => {
        if (original === undefined || !brightnessChanged.current) return;
        if (system && Platform.OS === 'android') await Brightness.restoreSystemBrightnessAsync();
        else await Brightness.setBrightnessAsync(original);
      }).catch(() => {});
    };
  }, []);
  const changeBrightness = (delta: number) => {
    if (brightness === null) return;
    const next = step(brightness, delta, 0.05, 1, 2);
    setBrightness(next);
    brightnessChanged.current = true;
    brightnessQueue.current = brightnessQueue.current.then(() => Brightness.setBrightnessAsync(next)).catch(() => {});
  };
  const sizePct = (prefs.readerSize - READER_MIN_SIZE) / (READER_MAX_SIZE - READER_MIN_SIZE);
  const marginPct = (prefs.readerMargin - READER_MIN_MARGIN) / (READER_MAX_MARGIN - READER_MIN_MARGIN);
  const zoomPct = (prefs.readerPdfZoom - READER_MIN_ZOOM) / (READER_MAX_ZOOM - READER_MIN_ZOOM);
  const reflows = format === 'epub' || format === 'txt';
  const pdf = format === 'pdf';

  return (
    <Sheet open={open} title={t('reader.settings.title')} onClose={onClose}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
          <View style={{ flex: 1 }}>
            <Text variant="body" weight={700}>{t('reader.settings.perBook')}</Text>
            <Text variant="small" color="dim">{t(perBook ? 'reader.settings.perBookOn' : 'reader.settings.perBookOff')}</Text>
          </View>
          <Switch accessibilityLabel={t('reader.settings.perBook')} value={perBook} onValueChange={(on) => void setPerBook(on)} />
        </View>
        {reflows ? (
          <>
            <Text variant="label" color="faint" style={{ marginTop: 6 }}>{t('reader.settings.font')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {FAMILIES.map((f) => {
                const on = prefs.readerFont === f.id;
                const label = t(f.labelKey);
                return (
                  <PressableScale
                    key={f.id}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: on }}
                    onPress={() => set({ readerFont: f.id })}
                    style={{ minHeight: 62, minWidth: 76, padding: 8, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? c.text : c.surface3 }}
                  >
                    <Text style={[{ fontSize: 21, color: on ? c.bg : c.text }, f.sample]}>Aa</Text>
                    <Text variant="caption" color={on ? c.bg : c.text}>{label}</Text>
                  </PressableScale>
                );
              })}
            </View>

            <Text variant="label" color="faint" style={{ marginTop: 22 }}>{t('reader.settings.paragraph')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 }}>
              <IconButton icon="minus" label={t('reader.settings.fontDecrease')} size={44} onPress={() => set({ readerSize: step(prefs.readerSize, -1, READER_MIN_SIZE, READER_MAX_SIZE, 0) })} />
              <View style={{ flex: 1, gap: 6 }}>
                <ProgressBar value={sizePct} height={4} delay={0} color={accent} />
                <Text variant="caption" color="dim" align="center">{t('reader.settings.size', { n: prefs.readerSize })}</Text>
              </View>
              <IconButton icon="plus" label={t('reader.settings.fontIncrease')} size={44} onPress={() => set({ readerSize: step(prefs.readerSize, 1, READER_MIN_SIZE, READER_MAX_SIZE, 0) })} />
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
              <IconButton icon="minus" label={t('reader.settings.lineSpacingDecrease')} size={44} onPress={() => set({ readerLineSpacing: step(prefs.readerLineSpacing, -0.1, 1.2, 2.4) })} />
              <Text variant="caption" color="dim" align="center" style={{ flex: 1 }}>
                {t('reader.settings.lineSpacing', { n: formatNumber(prefs.readerLineSpacing, locale) })}
              </Text>
              <IconButton icon="plus" label={t('reader.settings.lineSpacingIncrease')} size={44} onPress={() => set({ readerLineSpacing: step(prefs.readerLineSpacing, 0.1, 1.2, 2.4) })} />
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
              <IconButton icon="minus" label={t('reader.settings.marginDecrease')} size={44} onPress={() => set({ readerMargin: step(prefs.readerMargin, -4, READER_MIN_MARGIN, READER_MAX_MARGIN, 0) })} />
              <View style={{ flex: 1, gap: 6 }}>
                <ProgressBar value={marginPct} height={4} delay={0} color={accent} />
                <Text variant="caption" color="dim" align="center">{t('reader.settings.margin', { n: prefs.readerMargin })}</Text>
              </View>
              <IconButton icon="plus" label={t('reader.settings.marginIncrease')} size={44} onPress={() => set({ readerMargin: step(prefs.readerMargin, 4, READER_MIN_MARGIN, READER_MAX_MARGIN, 0) })} />
            </View>

            <Text variant="label" color="faint" style={{ marginTop: 22 }}>{t('reader.settings.layout')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
              <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.justify')}</Text>
              <Switch accessibilityLabel={t('reader.settings.justify')} value={prefs.readerJustify} onValueChange={(readerJustify) => set({ readerJustify })} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
              <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.hyphenate')}</Text>
              <Switch accessibilityLabel={t('reader.settings.hyphenate')} value={prefs.readerHyphenate} onValueChange={(readerHyphenate) => set({ readerHyphenate })} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
              <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.bold')}</Text>
              <Switch accessibilityLabel={t('reader.settings.bold')} value={prefs.readerWeight === 700} onValueChange={(on) => set({ readerWeight: on ? 700 : 400 })} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
              <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.pageMode')}</Text>
              <Switch accessibilityLabel={t('reader.settings.pageMode')} value={prefs.readerPaged} onValueChange={(readerPaged) => set({ readerPaged })} />
            </View>
            <View style={{ gap: 6, marginTop: 4 }}>
              <Text variant="small">{t('reader.settings.tapZones')}</Text>
              <Segmented
                options={[t('reader.settings.tapZones.default'), t('reader.settings.tapZones.wide'), t('reader.settings.tapZones.swapped')]}
                index={['default', 'wide', 'swapped'].indexOf(prefs.readerTapZones)}
                onChange={(i) => set({ readerTapZones: (['default', 'wide', 'swapped'] as const)[i] })}
              />
            </View>
            {prefs.readerPaged ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
                <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.pageAnimation')}</Text>
                <Switch accessibilityLabel={t('reader.settings.pageAnimation')} value={prefs.readerAnimate} onValueChange={(readerAnimate) => set({ readerAnimate })} />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
              <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.columns')}</Text>
              <Switch accessibilityLabel={t('reader.settings.columns')} value={prefs.readerColumns === 2} onValueChange={(on) => set({ readerColumns: on ? 2 : 1 })} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 }}>
              <IconButton icon="minus" label={t('reader.settings.indentDecrease')} size={44} onPress={() => set({ readerIndent: step(prefs.readerIndent, -0.2, 0, 2) })} />
              <Text variant="caption" color="dim" align="center" style={{ flex: 1 }}>
                {t('reader.settings.indent', { n: formatNumber(prefs.readerIndent, locale) })}
              </Text>
              <IconButton icon="plus" label={t('reader.settings.indentIncrease')} size={44} onPress={() => set({ readerIndent: step(prefs.readerIndent, 0.2, 0, 2) })} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 }}>
              <IconButton icon="minus" label={t('reader.settings.paragraphGapDecrease')} size={44} onPress={() => set({ readerParagraphGap: step(prefs.readerParagraphGap, -0.1, 0.3, 1.8) })} />
              <Text variant="caption" color="dim" align="center" style={{ flex: 1 }}>
                {t('reader.settings.paragraphGap', { n: formatNumber(prefs.readerParagraphGap, locale) })}
              </Text>
              <IconButton icon="plus" label={t('reader.settings.paragraphGapIncrease')} size={44} onPress={() => set({ readerParagraphGap: step(prefs.readerParagraphGap, 0.1, 0.3, 1.8) })} />
            </View>
          </>
        ) : null}

        {pdf ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 }}>
              <IconButton icon="minus" label={t('reader.settings.zoomDecrease')} size={44} onPress={() => set({ readerPdfZoom: step(prefs.readerPdfZoom, -0.1, READER_MIN_ZOOM, READER_MAX_ZOOM) })} />
              <View style={{ flex: 1, gap: 6 }}>
                <ProgressBar value={zoomPct} height={4} delay={0} color={accent} />
                <Text variant="caption" color="dim" align="center">{t('reader.settings.zoom', { n: Math.round(prefs.readerPdfZoom * 100) })}</Text>
              </View>
              <IconButton icon="plus" label={t('reader.settings.zoomIncrease')} size={44} onPress={() => set({ readerPdfZoom: step(prefs.readerPdfZoom, 0.1, READER_MIN_ZOOM, READER_MAX_ZOOM) })} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8, marginTop: 8 }}>
              <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.pdfScroll')}</Text>
              <Switch accessibilityLabel={t('reader.settings.pdfScroll')} value={prefs.readerPdfScroll} onValueChange={(readerPdfScroll) => set({ readerPdfScroll })} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
              <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.pdfCrop')}</Text>
              <Switch accessibilityLabel={t('reader.settings.pdfCrop')} value={prefs.readerPdfCrop} onValueChange={(readerPdfCrop) => set({ readerPdfCrop })} />
            </View>
          </>
        ) : null}

        <Text variant="label" color="faint" style={{ marginTop: 18 }}>{t('reader.settings.screen')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {ORIENTATIONS.map(([id, labelKey]) => {
            const on = prefs.readerOrientation === id;
            const label = t(labelKey);
            return (
              <PressableScale
                key={id}
                accessibilityRole="button"
                accessibilityLabel={t('reader.a11y.orientation', { name: label })}
                accessibilityState={{ selected: on }}
                onPress={() => set({ readerOrientation: id })}
                style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 14, justifyContent: 'center', backgroundColor: on ? c.text : c.surface3 }}
              >
                <Text variant="small" color={on ? c.bg : c.text}>{label}</Text>
              </PressableScale>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
          <Text variant="small" style={{ flex: 1 }}>{t('reader.settings.volumeKeys')}</Text>
          <Switch accessibilityLabel={t('reader.settings.volumeKeys')} value={prefs.readerVolumeKeys} onValueChange={(readerVolumeKeys) => set({ readerVolumeKeys })} />
        </View>

        <Text variant="label" color="faint" style={{ marginTop: 18 }}>{t('reader.settings.theme')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 }}>
          {readerThemes.map((rt, i) => {
            const on = prefs.readerTheme === i;
            return (
              <PressableScale
                key={rt.id}
                accessibilityLabel={t('reader.a11y.theme', { name: rt.name })}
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
                    backgroundColor: rt.bg,
                    borderWidth: on ? 2 : 1,
                    borderColor: on ? accent : c.surface3,
                  }}
                />
                <Text variant="caption" color={on ? 'text' : 'dim'} numberOfLines={1}>{rt.name}</Text>
              </PressableScale>
            );
          })}
        </View>

        {brightness !== null ? (
          <>
            <Text variant="label" color="faint" style={{ marginTop: 18 }}>{t('reader.settings.brightness')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
              <IconButton icon="minus" label={t('reader.settings.brightnessDecrease')} size={44} onPress={() => changeBrightness(-0.1)} />
              <View style={{ flex: 1, gap: 6 }}>
                <ProgressBar value={brightness} height={4} delay={0} color={accent} />
                <Text variant="caption" color="dim" align="center">{Math.round(brightness * 100)}%</Text>
              </View>
              <IconButton icon="plus" label={t('reader.settings.brightnessIncrease')} size={44} onPress={() => changeBrightness(0.1)} />
            </View>
          </>
        ) : null}
        <Text variant="label" color="faint" style={{ marginTop: 18 }}>{t('reader.settings.dim')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
          <IconButton icon="close" label={t('reader.settings.dimLess')} size={44} onPress={() => set({ readerDim: step(prefs.readerDim, -0.1, 0, 0.6) })} />
          <View style={{ flex: 1, gap: 6 }}>
            <ProgressBar value={prefs.readerDim / 0.6} height={4} delay={0} color={accent} />
            <Text variant="caption" color="dim" align="center">
              {prefs.readerDim === 0 ? t('reader.settings.dimOff') : `${Math.round((prefs.readerDim / 0.6) * 100)}%`}
            </Text>
          </View>
          <IconButton icon="plus" label={t('reader.settings.dimMore')} size={44} onPress={() => set({ readerDim: step(prefs.readerDim, 0.1, 0, 0.6) })} />
        </View>
      </ScrollView>
    </Sheet>
  );
}
