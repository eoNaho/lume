import { useMemo } from 'react';
import { View } from 'react-native';
import { useT } from '@/core/i18n';
import { weekdayLetter } from '@/core/date';
import { usePrefs } from '@/core/prefs';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import type { ReadingSession } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { ProgressBar } from '@/ui/Progress';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { currentStreak, lastWeek, minutesByDay } from './calc';

/** Encaixado no slot `home.body`: meta do dia e sequência de leitura. */
export function HomeProgress() {
  const t = useT();
  const { c, accent } = useTheme();
  const goal = usePrefs((s) => s.prefs.dailyGoalMin);
  const sessions = useDocs<ReadingSession>(COLL.sessions);
  const byDay = useMemo(() => minutesByDay(sessions), [sessions]);
  const week = useMemo(() => lastWeek(byDay), [byDay]);
  const streak = useMemo(() => currentStreak(byDay), [byDay]);
  const today = week[6].minutes;

  return (
    <>
      <Reveal i={2}>
        <View style={{ backgroundColor: c.surface2, borderRadius: 22, height: 60, overflow: 'hidden', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
            <ProgressBar value={today / goal} height={60} color={accent} track="transparent" delay={450} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18 }}>
            <Text variant="title" size={16} color={today / goal > 0.35 ? c.onAccent : c.text}>{t('stats.dailyGoal')}</Text>
            <Text variant="small" color="dim">{t('stats.dailyProgress', { done: today, goal })}</Text>
          </View>
        </View>
      </Reveal>

      <Reveal i={3}>
        <View style={{ backgroundColor: c.surface2, borderRadius: 24, padding: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
              <Text variant="title" size={17}>{t('stats.streak')}</Text>
              <Text variant="title" size={17} color="accent">{t('common.units.day', { n: streak })}</Text>
            </View>
            <Text variant="small" color="dim">{t(streak > 0 ? 'stats.keepGoing' : 'stats.startStreak')}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 14 }}>
            {week.map((d) => {
              const done = d.minutes > 0;
              return (
                <View
                  key={d.day}
                  accessibilityLabel={done ? t('stats.dayRead', { day: d.day, n: d.minutes }) : t('stats.dayEmpty', { day: d.day })}
                  style={{
                    flex: 1,
                    height: 74,
                    borderRadius: 12,
                    paddingVertical: 8,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: done ? accent : c.surface3,
                    borderWidth: d.today ? 1.5 : 0,
                    borderColor: c.text,
                  }}
                >
                  {done ? <Icon name="check" size={16} color={c.onAccent} stroke={2.4} /> : <View style={{ height: 16 }} />}
                  <Text variant="caption" weight={700} color={done ? c.onAccent : c.faint}>{weekdayLetter(d.day, t('common.weekdays.letters'))}</Text>
                </View>
              );
            })}
          </View>
        </View>
      </Reveal>
    </>
  );
}
