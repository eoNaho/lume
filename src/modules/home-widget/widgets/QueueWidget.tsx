import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { translate } from '@/core/i18n';
import { arrowRightIconSvg, neutralCardBackdropSvg, queueShelfSvg } from '../art';
import { WIDGET_FONTS, queueLayout } from '../layout';
import type { WidgetBundle, WidgetSizeProps } from '../types';

export type QueueWidgetProps = WidgetBundle & WidgetSizeProps;

/** Widget adaptivo (2×1 a 5×2, padrão 4×1) · Estante 2.5D de Próximas leituras da fila Quero ler. */
export function QueueWidget({ queue, locale, theme: t, width = 336, height = 108 }: QueueWidgetProps) {
  const layout = queueLayout(width, height);
  const items = queue.slice(0, layout.maxBooks);

  return (
    <OverlapWidget
      clickAction="OPEN_APP"
      accessibilityLabel={translate(locale, 'widget.queueTitle')}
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
          flexDirection: 'column',
          justifyContent: 'space-between',
          paddingHorizontal: layout.padX,
          paddingTop: layout.padTop,
          paddingBottom: 0,
        }}
      >
        {layout.showHeader ? (
          <TextWidget
            text={translate(locale, 'widget.queueTitle')}
            maxLines={1}
            style={{
              color: t.text,
              fontSize: layout.titleSize,
              fontFamily: WIDGET_FONTS.serif,
              fontWeight: '500',
            }}
          />
        ) : null}

        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            flexGap: 10,
          }}
        >
          {items.length > 0 ? (
            <SvgWidget
              svg={queueShelfSvg(
                items.map((book) => ({ title: book.title, bg: book.cover.bg })),
                layout.shelfW,
                layout.shelfH,
                t,
              )}
              style={{ width: layout.shelfW, height: layout.shelfH }}
            />
          ) : (
            <FlexWidget style={{ flex: 1, paddingBottom: 14 }}>
              <TextWidget
                text={translate(locale, 'widget.queueEmpty')}
                maxLines={2}
                style={{ color: t.muted, fontSize: 12, fontWeight: '500' }}
              />
            </FlexWidget>
          )}

          <FlexWidget
            style={{
              width: layout.arrowSize,
              height: layout.arrowSize,
              borderRadius: Math.round(layout.arrowSize / 2),
              marginBottom: Math.max(12, Math.round(layout.shelfH * 0.28)),
              backgroundColor: t.surface,
              borderWidth: 1,
              borderColor: t.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SvgWidget svg={arrowRightIconSvg(t.text, 15)} style={{ width: 15, height: 15 }} />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
    </OverlapWidget>
  );
}
