import { FlexWidget, ImageWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { translate } from '@/core/i18n';
import { arrowRightIconSvg, bookPagesEdgeSvg, neutralCardBackdropSvg, recommendScenicCoverSvg } from '../art';
import { WIDGET_FONTS, recommendLayout } from '../layout';
import { isValidImageUri, type WidgetBundle, type WidgetSizeProps } from '../types';

export type RecommendWidgetProps = WidgetBundle & WidgetSizeProps;

/** Widget adaptivo (3×1 a 5×3, padrão 4×2) · Recomendações curadas com capa inclinada 2.5D e troca nos pontos. */
export function RecommendWidget({
  recommendation,
  recommendationIndex,
  recommendationTotal,
  locale,
  theme: t,
  width = 336,
  height = 172,
}: RecommendWidgetProps) {
  const layout = recommendLayout(width, height);
  const dots = Math.max(1, Math.min(3, recommendationTotal || 3));
  const activeDot = recommendationTotal > 0 ? recommendationIndex % dots : 0;

  return (
    <OverlapWidget
      clickAction="OPEN_APP"
      accessibilityLabel={
        recommendation
          ? `${translate(locale, 'widget.recommendEyebrow')}: ${recommendation.title}`
          : translate(locale, 'widget.recommendTitle')
      }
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
          alignItems: 'flex-end',
          paddingLeft: layout.padX,
          paddingRight: Math.max(8, layout.padX - 4),
          paddingTop: layout.padY,
          paddingBottom: 0,
          flexGap: 10,
        }}
      >
        <FlexWidget
          style={{
            flex: 1,
            height: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'space-between',
            paddingBottom: layout.padY,
          }}
        >
          <FlexWidget style={{ flexDirection: 'column', flexGap: 3 }}>
            <TextWidget
              text={translate(locale, 'widget.recommendEyebrow')}
              maxLines={1}
              style={{
                color: t.muted,
                fontSize: layout.mode === 'compact' ? 8.5 : 9.5,
                fontWeight: '700',
                letterSpacing: 1.1,
              }}
            />

            <FlexWidget
              style={{
                width: 22,
                height: 2,
                borderRadius: 2,
                backgroundColor: t.accent,
                marginVertical: 2,
              }}
            />

            <TextWidget
              text={recommendation?.title ?? translate(locale, 'widget.recommendEmptyTitle')}
              maxLines={1}
              truncate="END"
              style={{
                color: t.text,
                fontSize: layout.titleSize,
                fontFamily: WIDGET_FONTS.serifItalic,
                fontStyle: 'italic',
                fontWeight: '600',
              }}
            />

            {recommendation ? (
              <TextWidget
                text={recommendation.author}
                maxLines={1}
                truncate="END"
                style={{ color: t.muted, fontSize: layout.authorSize, fontWeight: '500' }}
              />
            ) : null}

            {layout.showDesc ? (
              <TextWidget
                text={recommendation?.description || translate(locale, 'widget.recommendEmptyBody')}
                maxLines={layout.descLines}
                truncate="END"
                style={{ color: t.muted, fontSize: layout.descSize, fontWeight: '400', marginTop: 3 }}
              />
            ) : null}

            {layout.showReason && recommendation?.reason ? (
              <TextWidget
                text={recommendation.reason}
                maxLines={1}
                truncate="END"
                style={{ color: t.accent, fontSize: 10.5, fontWeight: '600', marginTop: 2 }}
              />
            ) : null}
          </FlexWidget>

          <FlexWidget
            clickAction={recommendationTotal > 1 ? 'WIDGET_CLICK' : 'OPEN_APP'}
            clickActionData={recommendationTotal > 1 ? { action: 'NEXT_REC' } : undefined}
            accessibilityLabel={translate(locale, 'widget.recommendNext')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 4,
              paddingRight: 16,
              flexGap: 7,
            }}
          >
            {Array.from({ length: dots }, (_, i) => (
              <FlexWidget
                key={i}
                style={{
                  width: layout.dotSize,
                  height: layout.dotSize,
                  borderRadius: Math.round(layout.dotSize / 2),
                  backgroundColor: i === activeDot ? t.accent : t.track,
                }}
              />
            ))}
          </FlexWidget>
        </FlexWidget>

        <OverlapWidget style={{ width: layout.coverW + 22, height: layout.coverH }}>
          <FlexWidget
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              marginTop: 4,
              marginLeft: 2,
              rotation: 5,
            }}
          >
            {recommendation && isValidImageUri(recommendation.coverUrl) ? (
              <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
                <ImageWidget
                  image={recommendation.coverUrl}
                  imageWidth={layout.coverW}
                  imageHeight={layout.coverH}
                  radius={6}
                  resizeMode="cover"
                  style={{ width: layout.coverW, height: layout.coverH }}
                />
                <SvgWidget
                  svg={bookPagesEdgeSvg(layout.coverH - 2, t)}
                  style={{ width: 9, height: layout.coverH - 2 }}
                />
              </FlexWidget>
            ) : (
              <SvgWidget
                svg={recommendScenicCoverSvg(layout.coverW + 10, layout.coverH, t)}
                style={{ width: layout.coverW + 10, height: layout.coverH }}
              />
            )}
          </FlexWidget>

          <FlexWidget
            style={{
              width: 'match_parent',
              height: 'match_parent',
              alignItems: 'flex-end',
              justifyContent: 'flex-end',
              paddingBottom: 12,
              paddingRight: 2,
            }}
          >
            <FlexWidget
              style={{
                width: layout.arrowSize,
                height: layout.arrowSize,
                borderRadius: Math.round(layout.arrowSize / 2),
                backgroundColor: t.pillBg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SvgWidget
                svg={arrowRightIconSvg(t.pillFg, Math.round(layout.arrowSize * 0.45))}
                style={{ width: Math.round(layout.arrowSize * 0.45), height: Math.round(layout.arrowSize * 0.45) }}
              />
            </FlexWidget>
          </FlexWidget>
        </OverlapWidget>
      </FlexWidget>
    </OverlapWidget>
  );
}
