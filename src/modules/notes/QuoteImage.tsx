import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Alert, ScrollView, Share, View } from 'react-native';
import { Canvas, Line, LinearGradient, RoundedRect, vec } from '@shopify/react-native-skia';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { useT } from '@/core/i18n';
import type { Book, Note } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { useExtractedCoverPalette } from '@/visual-engine/generators/coverPaletteSkia';
import { MaterialSurface } from '@/visual-engine/materials/MaterialSurface';
import { Book3D } from '@/visual-engine/renderers/Book3D';
import { toVisualBook } from '@/visual-engine/types';
import { quoteToShareText } from './markdown';
import {
  CARD_EXPORT_W,
  CARD_W,
  QUOTE_CARD_STYLES,
  clipQuote,
  quoteCardHeight,
  quoteFontSize,
  resolveQuoteCardPalette,
  type QuoteCardFormat,
  type QuoteCardStyleId,
} from './quoteCard';

/** Cartão editorial em Skia (shader de material + iluminação sutil + Book3D + tipografia nativa Lume). */
function QuoteCard({
  note,
  book,
  styleId,
  format,
  scale = 1,
}: {
  note: Note;
  book?: Book;
  styleId: QuoteCardStyleId;
  format: QuoteCardFormat;
  scale?: number;
}) {
  const t = useT();
  const { accent } = useTheme();
  const visualBook = useMemo(() => (book ? toVisualBook(book) : null), [book]);
  const coverPal = useExtractedCoverPalette(
    book?.id ?? 'quote-none',
    visualBook?.coverUrl,
    visualBook?.coverRevision,
  );

  const palette = useMemo(
    () =>
      resolveQuoteCardPalette(styleId, {
        dominant: coverPal?.dominant,
        coverBg: book?.cover.bg,
        coverFg: book?.cover.fg,
        accent,
      }),
    [styleId, coverPal?.dominant, book?.cover.bg, book?.cover.fg, accent],
  );

  const width = CARD_W;
  const height = quoteCardHeight(format);
  const quote = clipQuote(note.quote, format === 'story' ? 460 : 380);
  const fontSize = quoteFontSize(quote.length);

  return (
    <View
      collapsable={false}
      style={{
        width: Math.round(width * scale),
        height: Math.round(height * scale),
        borderRadius: scale < 1 ? 18 : 0,
        overflow: 'hidden',
      }}
    >
      <View
        collapsable={false}
        style={{
          width,
          height,
          backgroundColor: palette.bg,
          transform: scale < 1 ? [{ scale }] : undefined,
          transformOrigin: 'top left',
        }}
      >
        {/* Camada Skia: textura procedural de papel/tecido/capa + moldura editorial + luz suave */}
        <Canvas style={{ position: 'absolute', left: 0, top: 0, width, height }}>
          <MaterialSurface
            material={palette.material}
            color={palette.bg}
            x={0}
            y={0}
            width={width}
            height={height}
            r={0}
            seed={note.id.length * 97 + (book?.id.length ?? 7) * 31}
          />
          <RoundedRect x={0} y={0} width={width} height={height} r={0}>
            <LinearGradient
              start={vec(0, 0)}
              end={vec(width, height)}
              colors={
                palette.isLight
                  ? ['rgba(255,252,246,0.22)', 'rgba(255,255,255,0)', 'rgba(24,18,12,0.08)']
                  : ['rgba(255,248,238,0.09)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.24)']
              }
              positions={[0, 0.45, 1]}
            />
          </RoundedRect>
          {styleId !== 'minimal' ? (
            <RoundedRect
              x={16}
              y={16}
              width={width - 32}
              height={height - 32}
              r={14}
              style="stroke"
              strokeWidth={1}
              color={palette.isLight ? 'rgba(24,20,16,0.10)' : 'rgba(255,248,240,0.12)'}
            />
          ) : null}
          <Line
            p1={vec(30, height - 102)}
            p2={vec(width - 30, height - 102)}
            color={palette.isLight ? 'rgba(24,20,16,0.12)' : 'rgba(255,248,240,0.14)'}
            strokeWidth={1}
          />
        </Canvas>

        {/* Conteúdo tipográfico + Book3D no rodapé */}
        <View
          style={{
            flex: 1,
            paddingHorizontal: 30,
            paddingTop: format === 'story' ? 56 : 32,
            paddingBottom: 24,
            justifyContent: 'space-between',
          }}
        >
          <View style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 22, height: 3, borderRadius: 2, backgroundColor: palette.accent }} />
              <Text variant="caption" weight={700} color={palette.muted} style={{ letterSpacing: 1.4 }}>
                {book?.genre ? book.genre.toUpperCase() : t('notes.card.quoteLabel')}
              </Text>
            </View>
            <Text
              variant="headline"
              size={fontSize}
              color={palette.fg}
              style={{
                lineHeight: Math.round(fontSize * 1.42),
                letterSpacing: -0.3,
              }}
            >
              “{quote}”
            </Text>
            {note.text ? (
              <Text variant="small" color={palette.muted} numberOfLines={2} style={{ marginTop: 4, lineHeight: 19 }}>
                {note.text}
              </Text>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {visualBook ? (
              <View style={{ marginLeft: -10, marginVertical: -12 }}>
                <Book3D book={visualBook} width={44} rotationDeg={6} showShadow={false} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text variant="body" weight={700} size={14} color={palette.fg} numberOfLines={2}>
                {book?.title ?? 'Livro'}
              </Text>
              {book?.author ? (
                <Text variant="caption" color={palette.muted} numberOfLines={1} style={{ marginTop: 2 }}>
                  {book.author}
                  {note.page > 0 ? ` · p. ${note.page}` : ''}
                </Text>
              ) : null}
            </View>
            <Text variant="caption" weight={800} color={palette.muted} style={{ letterSpacing: 1.2, opacity: 0.7 }}>
              LUME
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * Abre um estúdio rápido de cartão de citação em Skia:
 * permite escolher o estilo (Papel, Editorial, Capa, Minimal) e o formato (4:5 ou Stories 9:16),
 * captura em alta resolução (1080 px) e compartilha.
 */
export function useQuoteImage(): { share: (note: Note, book?: Book) => void; host: ReactNode } {
  const t = useT();
  const { c, accent } = useTheme();
  const [job, setJob] = useState<{ note: Note; book?: Book } | null>(null);
  const [styleId, setStyleId] = useState<QuoteCardStyleId>('paper');
  const [format, setFormat] = useState<QuoteCardFormat>('portrait');
  const [exporting, setExporting] = useState(false);
  const exportRef = useRef<ComponentRef<typeof View>>(null);

  const styleLabels: Record<QuoteCardStyleId, string> = {
    paper: t('notes.card.stylePaper'),
    dark: t('notes.card.styleDark'),
    cover: t('notes.card.styleCover'),
    minimal: t('notes.card.styleMinimal'),
  };

  const handleExport = async () => {
    if (!job || exporting) return;
    setExporting(true);
    try {
      await new Promise((r) => setTimeout(r, 120));
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error(t('notes.card.sharingUnavailable'));
      }
      const uri = await captureRef(exportRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
        width: CARD_EXPORT_W,
      });
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: t('notes.card.shareDialog'),
        UTI: 'public.png',
      });
      setJob(null);
    } catch (e) {
      const current = job;
      Alert.alert(t('notes.card.exportErrorTitle'), e instanceof Error ? e.message : String(e), [
        { text: t('common.close'), style: 'cancel' },
        {
          text: t('notes.card.sendAsText'),
          onPress: () => {
            void Share.share({ message: quoteToShareText(current.note, current.book) }).catch(() => {});
            setJob(null);
          },
        },
      ]);
    } finally {
      setExporting(false);
    }
  };

  const previewScale = format === 'story' ? 0.56 : 0.72;

  const host = job ? (
    <>
      <Sheet
        open
        title={t('notes.card.sheetTitle')}
        onClose={() => {
          if (!exporting) setJob(null);
        }}
      >
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>
          {/* Prévia ao vivo do cartão editorial */}
          <View style={{ alignItems: 'center', paddingVertical: 4 }}>
            <QuoteCard
              note={job.note}
              book={job.book}
              styleId={styleId}
              format={format}
              scale={previewScale}
            />
          </View>

          {/* Seletor de estilo */}
          <View style={{ gap: 8 }}>
            <Text variant="caption" color="dim" weight={700}>
              {t('notes.card.styleLabel')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {QUOTE_CARD_STYLES.map((id) => {
                const on = id === styleId;
                return (
                  <PressableScale
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => setStyleId(id)}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 14,
                      borderRadius: 22,
                      justifyContent: 'center',
                      backgroundColor: on ? accent : c.surface2,
                      borderWidth: 1,
                      borderColor: on ? accent : c.border,
                    }}
                  >
                    <Text variant="small" weight={700} color={on ? 'onAccent' : 'text'}>
                      {styleLabels[id]}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </View>

          {/* Seletor de formato 4:5 vs Stories 9:16 */}
          <View style={{ gap: 8 }}>
            <Text variant="caption" color="dim" weight={700}>
              {t('notes.card.formatLabel')}
            </Text>
            <Segmented
              options={[t('notes.card.formatPortrait'), t('notes.card.formatStory')]}
              index={format === 'portrait' ? 0 : 1}
              onChange={(idx) => setFormat(idx === 0 ? 'portrait' : 'story')}
            />
          </View>

          <Button
            label={exporting ? t('notes.card.exporting') : t('notes.card.shareButton')}
            variant="accent"
            size="lg"
            style={exporting ? { opacity: 0.6 } : undefined}
            onPress={() => void handleExport()}
          />
        </ScrollView>
      </Sheet>

      {/* Cópia 1:1 fora da tela para captura nítida em 1080 px */}
      <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0 }}>
        <View ref={exportRef} collapsable={false}>
          <QuoteCard note={job.note} book={job.book} styleId={styleId} format={format} scale={1} />
        </View>
      </View>
    </>
  ) : null;

  return {
    share: (note, book) => setJob({ note, book }),
    host,
  };
}
