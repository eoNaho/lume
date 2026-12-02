import { FlexWidget, ImageWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { translate } from '@/core/i18n';
import { readableOn } from '@/theme/packs';
import {
  bookPagesEdgeSvg,
  bookmarkIconSvg,
  lumeMarkSvg,
  playIconSvg,
  proceduralCoverSvg,
  progressBarSvg,
  readingWaveBackdropSvg,
} from '../art';
import { WIDGET_FONTS, readingLayout } from '../layout';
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
        svg={readingWaveBackdropSvg(width, height, t, layout.radius, layout.coverW)}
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
            justifyContent: 'space-between',
          }}
        >
          <FlexWidget
            style={{
              width: 'match_parent',
              flexDirection: 'row',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
            }}
          >
            <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 1, paddingRight: layout.showBookmark ? 8 : 0 }}>
              <TextWidget
                text={translate(locale, 'widget.continue')}
                maxLines={1}
                style={{ color: t.muted, fontSize: layout.metaSize, fontWeight: '500' }}
              />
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

            {layout.showBookmark ? (
              <FlexWidget
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 10,
                  backgroundColor: t.surface,
                  borderWidth: 1,
                  borderColor: t.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <SvgWidget svg={bookmarkIconSvg(t.text, 15)} style={{ width: 15, height: 15 }} />
              </FlexWidget>
            ) : null}
          </FlexWidget>

          {book ? (
            <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: layout.mode === 'compact' ? 4 : 6 }}>
              <FlexWidget
                style={{
                  width: 'match_parent',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexGap: 8,
                }}
              >
                <SvgWidget
                  svg={progressBarSvg(progress, layout.barW, layout.barH, t)}
                  style={{ width: layout.barW, height: layout.barH }}
                />
                <TextWidget
                  text={`${progress}%`}
                  maxLines={1}
                  style={{ color: t.text, fontSize: layout.authorSize, fontWeight: '700' }}
                />
              </FlexWidget>

              <FlexWidget
                style={{
                  width: 'match_parent',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <FlexWidget style={{ flexDirection: 'column', flexGap: 2 }}>
                  <TextWidget
                    text={translate(locale, 'widget.pageShort', { read: book.read, total: book.pages })}
                    maxLines={1}
                    style={{ color: t.muted, fontSize: layout.metaSize, fontWeight: '500' }}
                  />
                  {layout.showGoalHint ? (
                    <TextWidget
                      text={translate(locale, 'widget.goal', { minutes, goal })}
                      maxLines={1}
                      style={{ color: t.faint, fontSize: 11, fontWeight: '500' }}
                    />
                  ) : null}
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
            </FlexWidget>
          ) : (
            <FlexWidget
              style={{
                width: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <TextWidget
                text={translate(locale, 'widget.open')}
                maxLines={1}
                style={{ color: t.muted, fontSize: layout.authorSize, fontWeight: '600' }}
              />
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
          )}
        </FlexWidget>
      </FlexWidget>
    </OverlapWidget>
  );
}
