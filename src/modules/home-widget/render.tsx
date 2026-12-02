import type { LumeWidgetName } from './model';
import { WIDGET_NAMES } from './model';
import type { WidgetBundle, WidgetSizeProps } from './types';
import { GoalWidget } from './widgets/GoalWidget';
import { MonthStatsWidget } from './widgets/MonthStatsWidget';
import { QueueWidget } from './widgets/QueueWidget';
import { ReadingWidget } from './widgets/ReadingWidget';
import { RecommendWidget } from './widgets/RecommendWidget';
import { ShortcutWidget } from './widgets/ShortcutWidget';
import { StreakWidget } from './widgets/StreakWidget';

/** Renderiza qualquer um dos 7 widgets Android do Lume pelo nome do provider. */
export function renderWidgetByName(name: LumeWidgetName, bundle: WidgetBundle, size?: WidgetSizeProps) {
  switch (name) {
    case WIDGET_NAMES.reading:
      return <ReadingWidget {...bundle} {...size} />;
    case WIDGET_NAMES.goal:
      return <GoalWidget {...bundle} {...size} />;
    case WIDGET_NAMES.shortcut:
      return <ShortcutWidget {...bundle} {...size} />;
    case WIDGET_NAMES.queue:
      return <QueueWidget {...bundle} {...size} />;
    case WIDGET_NAMES.recommend:
      return <RecommendWidget {...bundle} {...size} />;
    case WIDGET_NAMES.streak:
      return <StreakWidget {...bundle} {...size} />;
    case WIDGET_NAMES.monthStats:
      return <MonthStatsWidget {...bundle} {...size} />;
  }
}
