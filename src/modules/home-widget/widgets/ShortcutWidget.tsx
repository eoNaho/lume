import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { translate } from '@/core/i18n';
import { cardBackdropSvg, lumeMarkSvg } from '../art';
import { WIDGET_FONTS, shortcutLayout } from '../layout';
import type { WidgetBundle, WidgetSizeProps } from '../types';

export type ShortcutWidgetProps = WidgetBundle & WidgetSizeProps;

/** Widget adaptivo (1×1 bloco, 2×1 pílula horizontal ou 2×2 expandido) · Atalho Lume. */
export function ShortcutWidget({ locale, theme: t, width = 98, height = 98 }: ShortcutWidgetProps) {
  const layout = shortcutLayout(width, height);
  const pill = layout.mode === 'pill';

  return (
    <OverlapWidget
      clickAction="OPEN_APP"
      accessibilityLabel={translate(locale, 'widget.open')}
      style={{ width: 'match_parent', height: 'match_parent', borderRadius: layout.radius, overflow: 'hidden' }}
    >
      <SvgWidget
        svg={cardBackdropSvg(width, height, t, 0.5, 0.44, layout.radius)}
        style={{ width: 'match_parent', height: 'match_parent' }}
      />

      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          flexDirection: pill ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: 'center',
          flexGap: pill ? 10 : 4,
          padding: 8,
        }}
      >
        <SvgWidget svg={lumeMarkSvg(layout.markW, t)} style={{ width: layout.markW, height: layout.markH }} />
        {layout.mode !== 'tiny' ? (
          <TextWidget
            text="Lume"
            maxLines={1}
            style={{
              color: t.text,
              fontSize: layout.labelSize,
              fontFamily: WIDGET_FONTS.serifMedium,
              fontWeight: '600',
              textAlign: 'center',
            }}
          />
        ) : null}
      </FlexWidget>
    </OverlapWidget>
  );
}
