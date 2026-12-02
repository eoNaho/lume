import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { translate } from '@/core/i18n';
import { goalRingSvg, neutralCardBackdropSvg } from '../art';
import { goalLayout } from '../layout';
import type { WidgetBundle, WidgetSizeProps } from '../types';

export type GoalWidgetProps = WidgetBundle & WidgetSizeProps;

/** Widget adaptivo (2×1 horizontal, 2×2 padrão ou 3×3 expandido) · Meta diária com anel circular. */
export function GoalWidget({ minutes, goal, locale, theme: t, width = 168, height = 168 }: GoalWidgetProps) {
  const safeGoal = Math.max(1, goal);
  const ratio = Math.min(1, minutes / safeGoal);
  const pct = Math.round(ratio * 100);
  const layout = goalLayout(width, height);
  const horizontal = layout.orientation === 'horizontal';

  return (
    <OverlapWidget
      clickAction="OPEN_APP"
      accessibilityLabel={translate(locale, 'widget.goal', { minutes, goal: safeGoal })}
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
          flexDirection: horizontal ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: layout.pad,
          flexGap: horizontal ? 12 : 6,
        }}
      >
        <SvgWidget
          svg={goalRingSvg(ratio, layout.ringSize, t)}
          style={{ width: layout.ringSize, height: layout.ringSize }}
        />

        <FlexWidget
          style={{
            flexDirection: 'column',
            alignItems: horizontal ? 'flex-start' : 'center',
            justifyContent: 'center',
            flexGap: 2,
          }}
        >
          <TextWidget
            text={translate(locale, 'widget.goalTitle')}
            maxLines={1}
            style={{
              color: t.text,
              fontSize: layout.labelSize,
              fontWeight: '600',
              textAlign: horizontal ? 'left' : 'center',
            }}
          />

          <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: horizontal ? 'flex-start' : 'center' }}>
            <TextWidget
              text={String(minutes)}
              maxLines={1}
              style={{ color: t.text, fontSize: layout.valueSize, fontWeight: '800' }}
            />
            <TextWidget
              text={` / ${safeGoal} ${translate(locale, 'widget.minShort')}`}
              maxLines={1}
              style={{ color: t.muted, fontSize: layout.unitSize, fontWeight: '500', marginBottom: 2 }}
            />
          </FlexWidget>

          {layout.showPercent ? (
            <TextWidget
              text={`${pct}%`}
              maxLines={1}
              style={{ color: t.accent, fontSize: layout.labelSize, fontWeight: '700' }}
            />
          ) : null}
        </FlexWidget>
      </FlexWidget>
    </OverlapWidget>
  );
}
