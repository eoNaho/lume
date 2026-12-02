import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, ScrollView, Share, View } from 'react-native';
import { Canvas, Line, LinearGradient, RoundedRect, vec } from '@shopify/react-native-skia';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { useLocale, useT } from '@/core/i18n';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { buildBookSpineSpec } from '@/visual-engine/generators/seed';
import { MaterialSurface } from '@/visual-engine/materials/MaterialSurface';
import { BookSpine } from '@/visual-engine/renderers/BookSpine';
import { ShelfLedge } from '@/visual-engine/renderers/ShelfLedge';
import { toVisualBook } from '@/visual-engine/types';
import { MONTHS_PT, type YearSummary } from './calc';

const WRAP_W = 360;
const WRAP_H = 520;
const WRAP_EXPORT_W = 1080;

export interface YearWrapSheetProps {
  open: boolean;
  year: number;
  readerName: string;
  books: readonly Book[];
  summary: YearSummary;
  pagesRead: number;
  onClose: () => void;
}

function YearWrapVisual({
  year,
  readerName,
  books,
  summary,
  pagesRead,
  accent,
  scale = 1,
}: {
  year: number;
  readerName: string;
  books: readonly Book[];
  summary: YearSummary;
  pagesRead: number;
  accent: string;
  scale?: number;
}) {
  const t = useT();
  const locale = useLocale();
  const spines = useMemo(
    () => books.slice(0, 7).map((b) => buildBookSpineSpec(toVisualBook(b), { minHeight: 108, maxHeight: 136 })),
    [books],
  );
  const bg = '#151417';
  const fg = '#F3EEE5';
  const muted = '#A8A196';
  const hours = Math.round(summary.minutes / 60);

  return (
    <View
      collapsable={false}
      style={{
        width: Math.round(WRAP_W * scale),
        height: Math.round(WRAP_H * scale),
        borderRadius: scale < 1 ? 20 : 0,
        overflow: 'hidden',
      }}
    >
      <View
        collapsable={false}
        style={{
          width: WRAP_W,
          height: WRAP_H,
          backgroundColor: bg,
          transform: scale < 1 ? [{ scale }] : undefined,
          transformOrigin: 'top left',
        }}
      >
        <Canvas style={{ position: 'absolute', left: 0, top: 0, width: WRAP_W, height: WRAP_H }}>
          <MaterialSurface
            material="fabric"
            color={bg}
            x={0}
            y={0}
            width={WRAP_W}
            height={WRAP_H}
            r={0}
            seed={year * 73}
          />
          <RoundedRect x={0} y={0} width={WRAP_W} height={WRAP_H} r={0}>
            <LinearGradient
              start={vec(0, 0)}
              end={vec(WRAP_W, WRAP_H)}
              colors={['rgba(255,248,238,0.08)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.32)']}
              positions={[0, 0.45, 1]}
            />
          </RoundedRect>
          <RoundedRect
            x={14}
            y={14}
            width={WRAP_W - 28}
            height={WRAP_H - 28}
            r={16}
            style="stroke"
            strokeWidth={1}
            color="rgba(255,248,240,0.12)"
          />
          <Line
            p1={vec(28, WRAP_H - 64)}
            p2={vec(WRAP_W - 28, WRAP_H - 64)}
            color="rgba(255,248,240,0.12)"
            strokeWidth={1}
          />
        </Canvas>

        <View style={{ flex: 1, padding: 28, justifyContent: 'space-between' }}>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 20, height: 3, borderRadius: 2, backgroundColor: accent }} />
                <Text variant="caption" weight={700} color={muted} style={{ letterSpacing: 1.4 }}>
                  {t('stats.wrap.eyebrow', { year })}
                </Text>
              </View>
              <Text variant="caption" weight={800} color={muted} style={{ letterSpacing: 1.4 }}>
                LUME
              </Text>
            </View>
            <Text variant="headline" size={30} color={fg} style={{ letterSpacing: -0.5, marginTop: 4 }}>
              {t('stats.wrap.headline', { name: readerName })}
            </Text>
          </View>

          {/* Mini estante física dos livros concluídos no ano */}
          <View style={{ marginVertical: 4 }}>
            {spines.length > 0 ? (
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2 }}>
                  {spines.map((spec) => (
                    <BookSpine key={spec.id} spec={spec} compact />
                  ))}
                </View>
                <View style={{ marginTop: -8 }}>
                  <ShelfLedge color={accent} height={11} isLight={false} />
                </View>
              </View>
            ) : (
              <View
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: 'rgba(255,248,240,0.12)',
                  padding: 18,
                  alignItems: 'center',
                }}
              >
                <Text variant="small" color={muted} align="center">
                  {t('stats.wrap.emptyShelf')}
                </Text>
              </View>
            )}
          </View>

          {/* Números principais */}
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                [String(summary.booksFinished), t('stats.wrap.books')],
                [`${hours}h`, t('stats.wrap.hours')],
                [pagesRead.toLocaleString(locale), t('stats.wrap.pages')],
              ].map(([val, lbl]) => (
                <View
                  key={lbl}
                  style={{
                    flex: 1,
                    backgroundColor: 'rgba(255,255,255,0.05)',
                    borderRadius: 14,
                    paddingVertical: 10,
                    paddingHorizontal: 10,
                    borderWidth: 1,
                    borderColor: 'rgba(255,248,240,0.08)',
                  }}
                >
                  <Text variant="headline" size={22} color={fg}>{val}</Text>
                  <Text variant="caption" color={muted}>{lbl}</Text>
                </View>
              ))}
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4 }}>
              <Text variant="caption" color={muted} numberOfLines={1} style={{ flex: 1 }}>
                {[
                  summary.topGenre ? `${t('stats.wrap.topGenre')}: ${summary.topGenre}` : '',
                  summary.bestMonth !== null ? `${t('stats.wrap.bestMonth')}: ${MONTHS_PT[summary.bestMonth]}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || t('stats.wrap.footerFallback', { year })}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * Sheet de prévia e compartilhamento da Retrospectiva do Ano em imagem (1080 px).
 */
export function YearWrapSheet({
  open,
  year,
  readerName,
  books,
  summary,
  pagesRead,
  onClose,
}: YearWrapSheetProps) {
  const t = useT();
  const { accent } = useTheme();
  const [exporting, setExporting] = useState(false);
  const exportRef = useRef<ComponentRef<typeof View>>(null);

  if (!open) return null;

  const handleShare = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await new Promise((r) => setTimeout(r, 140));
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error(t('stats.wrap.sharingUnavailable'));
      }
      const uri = await captureRef(exportRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        width: WRAP_EXPORT_W,
      });
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: t('stats.wrap.shareDialog', { year }),
        UTI: 'public.png',
      });
      onClose();
    } catch (e) {
      const hours = Math.round(summary.minutes / 60);
      const fallbackText = t('stats.wrap.shareFallbackText', {
        year,
        books: summary.booksFinished,
        hours,
        pages: pagesRead,
      });
      Alert.alert(t('stats.wrap.exportErrorTitle'), e instanceof Error ? e.message : String(e), [
        { text: t('common.close'), style: 'cancel' },
        {
          text: t('stats.wrap.sendAsText'),
          onPress: () => {
            void Share.share({ message: fallbackText }).catch(() => {});
            onClose();
          },
        },
      ]);
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Sheet
        open
        title={t('stats.wrap.sheetTitle', { year })}
        onClose={() => {
          if (!exporting) onClose();
        }}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 12 }}>
          <View style={{ alignItems: 'center' }}>
            <YearWrapVisual
              year={year}
              readerName={readerName}
              books={books}
              summary={summary}
              pagesRead={pagesRead}
              accent={accent}
              scale={0.72}
            />
          </View>
          <Button
            label={exporting ? t('stats.wrap.exporting') : t('stats.wrap.shareButton')}
            variant="accent"
            size="lg"
            style={exporting ? { opacity: 0.6 } : undefined}
            onPress={() => void handleShare()}
          />
        </ScrollView>
      </Sheet>

      <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0 }}>
        <View ref={exportRef} collapsable={false}>
          <YearWrapVisual
            year={year}
            readerName={readerName}
            books={books}
            summary={summary}
            pagesRead={pagesRead}
            accent={accent}
            scale={1}
          />
        </View>
      </View>
    </>
  );
}
