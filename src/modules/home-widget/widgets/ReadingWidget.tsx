import { FlexWidget, ImageWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { translate } from '@/core/i18n';
import { readableOn } from '@/theme/packs';
import {
  bookPagesEdgeSvg,
  lumeMarkSvg,
  playIconSvg,
  proceduralCoverSvg,
  neutralCardBackdropSvg,
} from '../art';
import { WIDGET_FONTS, readingLayout } from '../layout';
import type { WidgetTheme } from '../model';
import { isValidImageUri, type WidgetBundle, type WidgetSizeProps } from '../types';

export type ReadingWidgetProps = WidgetBundle & WidgetSizeProps;

/** Widget adaptivo (3×1 a 5×3, padrão 4×2) · Leitura atual com capa 2.5D, progresso e retomada. */
export function ReadingWidget({
  book,
  progress,
  minutes,
  goal,
  locale,
  theme: t,
  width = 336,
  height = 168,
}: ReadingWidgetProps) {
  const layout = readingLayout(width, height);
  const coverBg = book?.cover.bg ?? t.surface;
  const coverFg = (book?.cover.fg ?? readableOn(coverBg)) as `#${string}`;

  return (
    <OverlapWidget
      clickAction="OPEN_APP"
      accessibilityLabel={book ? `${translate(locale, 'widget.continue')}: ${book.title}` : translate(locale, 'widget.open')}
      style={{ width: 'match_parent', height: 'match_parent', borderRadius: layout.radius, overflow: 'hidden' }}
    >
      <SvgWidget
        svg={neutralCardBackdropSvg(width, height, t, layout.radius)}
        style={{ width: 'match_parent', height: 'match_parent' }}
      />

      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: layout.padX,
          paddingVertical: layout.padY,
          flexGap: layout.gap,
        }}
      >
        {book ? (
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
            {isValidImageUri(book.thumb) ? (
              <ImageWidget
                image={book.thumb}
                imageWidth={layout.coverW}
                imageHeight={layout.coverH}
                radius={6}
                resizeMode="cover"
                style={{ width: layout.coverW, height: layout.coverH }}
              />
            ) : (
              <SvgWidget
                svg={proceduralCoverSvg(book.title, book.author, coverBg, coverFg, t.accent, layout.coverW, layout.coverH)}
                style={{ width: layout.coverW, height: layout.coverH }}
              />
            )}
            <SvgWidget
              svg={bookPagesEdgeSvg(layout.coverH - 2, t)}
              style={{ width: 9, height: layout.coverH - 2 }}
            />
          </FlexWidget>
        ) : (
          <FlexWidget
            style={{
              width: layout.coverW,
              height: layout.coverH,
              borderRadius: 12,
              backgroundColor: t.surface,
              borderWidth: 1,
              borderColor: t.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SvgWidget svg={lumeMarkSvg(Math.min(44, layout.coverW - 12), t)} style={{ width: Math.min(44, layout.coverW - 12), height: Math.round(Math.min(44, layout.coverW - 12) * 0.72) }} />
          </FlexWidget>
        )}

        <FlexWidget
          style={{
            flex: 1,
            height: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'center',
            flexGap: layout.mode === 'compact' ? 4 : 6,
          }}
        >
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: 1 }}>
            {layout.showLabel || !book ? (
              <TextWidget
                text={translate(locale, 'widget.continue')}
                maxLines={1}
                style={{ color: t.muted, fontSize: layout.metaSize, fontWeight: '500' }}
              />
            ) : null}
            <TextWidget
              text={book?.title ?? translate(locale, 'widget.empty')}
              maxLines={book ? 1 : 2}
              truncate="END"
              style={{
                color: t.text,
                fontSize: book ? layout.titleSize : 15,
                fontFamily: book ? WIDGET_FONTS.serifItalic : undefined,
                fontStyle: book ? 'italic' : 'normal',
                fontWeight: '600',
              }}
            />
            {book && layout.showAuthor ? (
              <TextWidget
                text={book.author}
                maxLines={1}
                truncate="END"
                style={{ color: t.muted, fontSize: layout.authorSize, fontWeight: '400' }}
              />
            ) : null}
          </FlexWidget>

          {book ? (
            <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: layout.mode === 'compact' ? 3 : 5 }}>
              <ProgressTrack percent={progress} height={layout.barH} theme={t} />
              <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <TextWidget
                  text={translate(locale, 'widget.pageShort', { read: book.read, total: book.pages })}
                  maxLines={1}
                  style={{ color: t.muted, fontSize: layout.metaSize, fontWeight: '500' }}
                />
                <TextWidget
                  text={`${progress}%`}
                  maxLines={1}
                  style={{ color: t.text, fontSize: layout.metaSize, fontWeight: '700' }}
                />
              </FlexWidget>
              {layout.showGoalHint ? (
                <TextWidget
                  text={translate(locale, 'widget.goal', { minutes, goal })}
                  maxLines={1}
                  style={{ color: t.faint, fontSize: 11, fontWeight: '500' }}
                />
              ) : null}
            </FlexWidget>
          ) : (
            <TextWidget
              text={translate(locale, 'widget.open')}
              maxLines={1}
              style={{ color: t.muted, fontSize: layout.authorSize, fontWeight: '600' }}
            />
          )}
        </FlexWidget>

        <FlexWidget
          style={{
            width: layout.playSize,
            height: layout.playSize,
            borderRadius: Math.round(layout.playSize / 2),
            backgroundColor: t.pillBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SvgWidget
            svg={playIconSvg(t.pillFg, Math.round(layout.playSize * 0.42))}
            style={{ width: Math.round(layout.playSize * 0.42), height: Math.round(layout.playSize * 0.42) }}
          />
        </FlexWidget>
      </FlexWidget>
    </OverlapWidget>
  );
}

/**
 * Barra de progresso feita de blocos flexíveis: acompanha a largura REAL da célula. Uma SVG de largura fixa
 * empurrava a coluna para fora do card quando o launcher informava um tamanho maior que o real.
 */
function ProgressTrack({ percent, height, theme: t }: { percent: number; height: number; theme: WidgetTheme }) {
  const done = Math.max(0, Math.min(100, Math.round(percent)));
  const fill = done > 0 ? Math.max(done, 3) : 0; // 1% ainda aparece como um ponto
  const radius = Math.round(height / 2);
  return (
    <FlexWidget style={{ width: 'match_parent', height, borderRadius: radius, backgroundColor: t.track, flexDirection: 'row' }}>
      {fill > 0 ? (
        <FlexWidget
          style={{
            flex: fill,
            height,
            borderRadius: radius,
            backgroundGradient: { from: t.accent, to: t.accentBright, orientation: 'LEFT_RIGHT' },
          }}
        />
      ) : null}
      {fill < 100 ? <FlexWidget style={{ flex: 100 - fill, height }} /> : null}
    </FlexWidget>
  );
}
