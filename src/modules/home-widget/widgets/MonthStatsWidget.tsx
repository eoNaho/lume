import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { translate } from '@/core/i18n';
import { cardBackdropSvg, miniChartIconSvg, monthBarsSvg } from '../art';
import { WIDGET_FONTS, monthStatsLayout } from '../layout';
import type { WidgetBundle, WidgetSizeProps } from '../types';

export type MonthStatsWidgetProps = WidgetBundle & WidgetSizeProps;

/** Widget adaptivo (2×1, 3×1, 4×1 ou 2×2) · Leituras do mês com barras luminosas de ritmo. */
export function MonthStatsWidget({
  booksFinishedMonth,
  monthBars,
  locale,
  theme: t,
  width = 176,
  height = 104,
}: MonthStatsWidgetProps) {
  const layout = monthStatsLayout(width, height);
  const unit = translate(locale, booksFinishedMonth === 1 ? 'widget.bookOne' : 'widget.bookMany');
  const bars = monthBars.slice(-layout.barCount);

  return (
    <OverlapWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`${translate(locale, 'widget.monthTitle')}: ${booksFinishedMonth} ${unit}`}
      style={{ width: 'match_parent', height: 'match_parent', borderRadius: layout.radius, overflow: 'hidden' }}
    >
      <SvgWidget
        svg={cardBackdropSvg(width, height, t, 0.78, 0.56, layout.radius)}
        style={{ width: 'match_parent', height: 'match_parent' }}
      />

      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          flexDirection: 'column',
          justifyContent: 'space-between',
          paddingHorizontal: layout.padX,
          paddingVertical: layout.padY,
        }}
      >
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', flexGap: 6 }}>
          <SvgWidget svg={miniChartIconSvg(t.accent, 14)} style={{ width: 14, height: 14 }} />
          <TextWidget
            text={translate(locale, 'widget.monthTitle')}
            maxLines={1}
            truncate="END"
            style={{ color: t.muted, fontSize: layout.titleSize, fontWeight: '500' }}
          />
        </FlexWidget>

        {layout.mode === 'tall' ? (
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'column', flexGap: 8 }}>
            <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end', flexGap: 5 }}>
              <TextWidget
                text={String(booksFinishedMonth)}
                maxLines={1}
                style={{ color: t.text, fontSize: layout.countSize, fontWeight: '800' }}
              />
              <TextWidget
                text={unit}
                maxLines={1}
                style={{ color: t.text, fontSize: layout.unitSize, fontFamily: WIDGET_FONTS.serif, fontWeight: '500', marginBottom: 4 }}
              />
            </FlexWidget>
            <SvgWidget
              svg={monthBarsSvg(bars, layout.barsW, layout.barsH, t)}
              style={{ width: layout.barsW, height: layout.barsH }}
            />
          </FlexWidget>
        ) : (
          <FlexWidget
            style={{
              width: 'match_parent',
              flexDirection: 'row',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              flexGap: 4,
            }}
          >
            <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end', flexGap: 4 }}>
              <TextWidget
                text={String(booksFinishedMonth)}
                maxLines={1}
                style={{ color: t.text, fontSize: layout.countSize, fontWeight: '800' }}
              />
              <TextWidget
                text={unit}
                maxLines={1}
                style={{ color: t.text, fontSize: layout.unitSize, fontFamily: WIDGET_FONTS.serif, fontWeight: '500', marginBottom: 3 }}
              />
            </FlexWidget>

            <SvgWidget
              svg={monthBarsSvg(bars, layout.barsW, layout.barsH, t)}
              style={{ width: layout.barsW, height: layout.barsH }}
            />
          </FlexWidget>
        )}
      </FlexWidget>
    </OverlapWidget>
  );
}
