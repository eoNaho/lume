import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HexColor } from 'react-native-android-widget';
import { translate, type Locale } from '@/core/i18n';
import type { Book } from '@/domain/types';
import type { Palette } from '@/theme/tokens';

export interface ReadingWidgetData {
  book?: Book;
  minutes: number;
  goal: number;
  locale: Locale;
  colors: Palette;
}

/** Mostra o livro em andamento e a meta diária usando somente dados locais. */
export function ReadingWidget({ book, minutes, goal, locale, colors: c }: ReadingWidgetData) {
  const color = c.text as HexColor;
  const muted = c.dim as HexColor;
  return (
    <FlexWidget clickAction="OPEN_APP" accessibilityLabel={translate(locale, 'widget.open')}
      style={{ width: 'match_parent', height: 'match_parent', padding: 16, borderRadius: 24, backgroundColor: c.surface2 as HexColor, flexDirection: 'column', justifyContent: 'space-between' }}>
      <TextWidget text={translate(locale, 'widget.continue')} maxLines={1} style={{ color: muted, fontSize: 13, fontWeight: '700' }} />
      <TextWidget text={book?.title ?? translate(locale, 'widget.empty')} maxLines={2} truncate="END" style={{ color, fontSize: 18, fontWeight: '700' }} />
      {book ? <TextWidget text={translate(locale, 'widget.progress', { read: book.read, total: book.pages })} maxLines={1} style={{ color: muted, fontSize: 12 }} /> : null}
      <TextWidget text={translate(locale, 'widget.goal', { minutes, goal })} maxLines={1} style={{ color, fontSize: 13 }} />
    </FlexWidget>
  );
}
