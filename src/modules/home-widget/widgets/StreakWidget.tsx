import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { translate } from '@/core/i18n';
import { cardBackdropSvg, checkIconSvg, flameIconSvg } from '../art';
import { streakLayout } from '../layout';
import type { WidgetBundle, WidgetSizeProps } from '../types';

export type StreakWidgetProps = WidgetBundle & WidgetSizeProps;

/** Widget adaptivo (2×1, 3×1, 4×1 ou 2×2) · Sequência de leitura com pílulas numeradas. */
export function StreakWidget({ streakDays, streakPills, locale, theme: t, width = 176, height = 104 }: StreakWidgetProps) {
  const layout = streakLayout(width, height);
  const daysText = translate(locale, streakDays === 1 ? 'widget.streakDayOne' : 'widget.streakDays', { count: streakDays });
  const visiblePills = streakPills.slice(0, layout.pillCount);

  return (
    <OverlapWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`${translate(locale, 'widget.streakTitle')}: ${daysText}`}
      style={{ width: 'match_parent', height: 'match_parent', borderRadius: layout.radius, overflow: 'hidden' }}
    >
      <SvgWidget
        svg={cardBackdropSvg(width, height, t, 0.2, 0.26, layout.radius)}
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
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 7 }}>
          <SvgWidget svg={flameIconSvg(t.accent, layout.flameSize)} style={{ width: layout.flameSize, height: layout.flameSize }} />
          <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
            <TextWidget
              text={translate(locale, 'widget.streakTitle')}
              maxLines={1}
              truncate="END"
              style={{ color: t.muted, fontSize: layout.titleSize, fontWeight: '500' }}
            />
            <TextWidget
              text={daysText}
              maxLines={1}
              style={{ color: t.text, fontSize: layout.daysSize, fontWeight: '800' }}
            />
          </FlexWidget>
        </FlexWidget>

        {layout.showHint ? (
          <TextWidget
            text={translate(locale, 'widget.item.streakHint')}
            maxLines={1}
            truncate="END"
            style={{ color: t.faint, fontSize: 11, fontWeight: '500' }}
          />
        ) : null}

        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexGap: layout.pillGap,
          }}
        >
          {visiblePills.map((pill) => (
            <FlexWidget
              key={pill.dayNumber}
              style={{
                flex: 1,
                height: layout.pillHeight,
                borderRadius: layout.pillRadius,
                backgroundColor: pill.active ? undefined : t.tile,
                backgroundGradient: pill.active
                  ? { from: t.accentBright, to: t.accentDeep, orientation: 'TOP_BOTTOM' }
                  : undefined,
                borderWidth: pill.active ? 0 : 1,
                borderColor: t.border,
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                flexGap: 1,
              }}
            >
              {pill.active && layout.showCheck ? (
                <SvgWidget svg={checkIconSvg(t.onAccent, 9)} style={{ width: 9, height: 9 }} />
              ) : null}
              <TextWidget
                text={pill.label}
                maxLines={1}
                style={{
                  color: pill.active ? t.onAccent : t.faint,
                  fontSize: layout.pillTextSize,
                  fontWeight: pill.active ? '800' : '600',
                }}
              />
            </FlexWidget>
          ))}
        </FlexWidget>
      </FlexWidget>
    </OverlapWidget>
  );
}
