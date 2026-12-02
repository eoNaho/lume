import { useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useLocale, useT, type MessageKey } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { weekdayLetter } from '@/core/date';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import type { Book, ReadingSession } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ProgressBar, Ring } from '@/ui/Progress';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { buildBookSpineSpec } from '@/visual-engine/generators/seed';
import { BookSpine } from '@/visual-engine/renderers/BookSpine';
import { ShelfLedge } from '@/visual-engine/renderers/ShelfLedge';
import { toVisualBook } from '@/visual-engine/types';
import { YearWrapSheet } from './YearWrapCard';
import { achievements, finishedThisYear, genreShares, lastWeek, longestStreak, minutesByDay, yearSummary } from './calc';
import { useBooks } from '@/domain/books';

const BAR_MAX = 90;

function Bar({ minutes, max, index, active }: { minutes: number; max: number; index: number; active: boolean }) {
  const { c, accent } = useTheme();
  const h = useSharedValue(0);
  useEffect(() => {
    h.value = withDelay(
      120 + index * 40,
      withTiming((minutes / max) * BAR_MAX, { duration: 500, easing: Easing.bezier(0.22, 1, 0.36, 1), reduceMotion: ReduceMotion.System }),
    );
  }, [minutes, max, index, h]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[{ width: '100%', borderRadius: 8, backgroundColor: active ? accent : c.surface3 }, style]} />;
}

export function StatsScreen() {
  const nav = useNav();
  const t = useT();
  const locale = useLocale();
  const { c, accent, isLight } = useTheme();
  const prefs = usePrefs((s) => s.prefs);
  const books = useBooks();
  const sessions = useDocs<ReadingSession>(COLL.sessions);
  const [wrapOpen, setWrapOpen] = useState(false);

  const byDay = useMemo(() => minutesByDay(sessions), [sessions]);
  const week = useMemo(() => lastWeek(byDay), [byDay]);
  const weekTotal = week.reduce((a, d) => a + d.minutes, 0);
  const max = Math.max(...week.map((d) => d.minutes), 1);
  const done = finishedThisYear(books);
  const goal = prefs.yearGoalBooks;
  const pagesRead = books.reduce((a, b) => a + b.read, 0);
  const hours = Math.round(sessions.reduce((a, s) => a + s.minutes, 0) / 60);
  const genres = useMemo(() => genreShares(books), [books]);
  const weekGoal = prefs.weeklyGoalMin;
  const year = new Date().getFullYear();
  const summary = useMemo(() => yearSummary(books, sessions, year), [books, sessions, year]);
  const finishedYearBooks = useMemo(
    () =>
      books
        .filter((b) => b.finishedAt && new Date(b.finishedAt).getFullYear() === year)
        .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0)),
    [books, year],
  );
  const badges = useMemo(() => achievements(books, sessions), [books, sessions]);
  const genreColors = [accent, c.text, c.dim, c.surface3];

  const tiles: [string, string, string, string][] = [
    [pagesRead.toLocaleString(locale), t('stats.tile.pages'), c.text, c.bg],
    [`${hours} h`, t('stats.tile.reading'), c.surface3, c.text],
    [String(longestStreak(byDay)), t('stats.tile.record'), accent, c.onAccent],
  ];

  return (
    <Screen tabBar glow="right" contentStyle={{ gap: 12 }}>
      <Reveal style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Text variant="display">{t('stats.title')}</Text>
        <Text variant="small" color="dim">{new Date().getFullYear()}</Text>
      </Reveal>

      <Reveal i={1}>
        <View style={{ backgroundColor: c.surface2, borderRadius: 28, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Ring value={done / goal}>
            <Text variant="headline" size={34}>{done}</Text>
            <Text variant="caption" color="dim">{t('stats.goalOf', { n: goal })}</Text>
          </Ring>
          <View style={{ flex: 1 }}>
            <Text variant="title">{t('stats.annualGoal')}</Text>
            <Text variant="small" color="dim" style={{ marginTop: 4, lineHeight: 19 }}>
              {done >= goal ? t('stats.goalReached') : t('stats.goalRemaining', { n: goal - done })}
            </Text>
          </View>
        </View>
      </Reveal>

      <Reveal i={2}>
        <View style={{ backgroundColor: c.surface2, borderRadius: 28, padding: 18 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="title" size={15}>{t('stats.weekMinutes')}</Text>
            <Text variant="small" color="dim">{t('stats.weekProgress', { done: weekTotal, goal: weekGoal })}</Text>
          </View>
          <View style={{ marginTop: 10 }}>
            <ProgressBar value={weekTotal / weekGoal} height={6} delay={120} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 140, marginTop: 14 }}>
            {week.map((d, i) => (
              <View key={d.day} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                <Text variant="caption" color="dim">{d.minutes}</Text>
                <Bar minutes={d.minutes} max={max} index={i} active={d.today} />
                <Text variant="caption" color="dim">{weekdayLetter(d.day, t('common.weekdays.letters'))}</Text>
              </View>
            ))}
          </View>
        </View>
      </Reveal>

      <Reveal i={3} style={{ flexDirection: 'row', gap: 8 }}>
        {tiles.map(([v, k, bg, fg]) => (
          <View key={k} style={{ flex: 1, backgroundColor: bg, borderRadius: 20, padding: 14 }}>
            <Text variant="headline" size={26} color={fg}>{v}</Text>
            <Text variant="caption" weight={600} color={fg}>{k}</Text>
          </View>
        ))}
      </Reveal>

      <Reveal i={4}>
        <View style={{ backgroundColor: c.surface2, borderRadius: 24, padding: 18 }}>
          <Text variant="title" size={15}>{t('stats.genres')}</Text>
          <View style={{ flexDirection: 'row', height: 14, borderRadius: 8, overflow: 'hidden', gap: 3, marginTop: 12 }}>
            {genres.map((g, i) => (
              <View key={g.genre} style={{ flex: g.share, backgroundColor: genreColors[i % genreColors.length] }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
            {genres.map((g, i) => (
              <View key={g.genre} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: genreColors[i % genreColors.length] }} />
                <Text variant="small" color="dim">{g.genre} {g.pct}%</Text>
              </View>
            ))}
          </View>
        </View>
      </Reveal>

      <Reveal i={5}>
        <View style={{ backgroundColor: c.surface2, borderRadius: 24, padding: 18, gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="title" size={15}>{t('stats.yearShelf.title', { year })}</Text>
            <Text variant="small" color="dim">
              {t('common.units.book', { n: finishedYearBooks.length })}
            </Text>
          </View>
          {finishedYearBooks.length > 0 ? (
            <View>
              <FlatList
                horizontal
                data={finishedYearBooks}
                keyExtractor={(b) => b.id}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 2, paddingTop: 8, paddingHorizontal: 4, alignItems: 'flex-end' }}
                renderItem={({ item: b }) => {
                  const spec = buildBookSpineSpec(toVisualBook(b), { minHeight: 112, maxHeight: 140 });
                  return (
                    <BookSpine
                      spec={spec}
                      onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
                    />
                  );
                }}
              />
              <View style={{ marginTop: -8 }}>
                <ShelfLedge color={accent} height={12} isLight={isLight} />
              </View>
            </View>
          ) : (
            <Text variant="small" color="dim">{t('stats.yearShelf.empty')}</Text>
          )}
        </View>
      </Reveal>

      <Reveal i={6}>
        <View style={{ backgroundColor: c.surface2, borderRadius: 24, padding: 18, gap: 12 }}>
          <Text variant="title" size={15}>{t('stats.summaryTitle', { year })}</Text>
          {summary.minutes === 0 && summary.booksFinished === 0 ? (
            <Text variant="small" color="dim">{t('stats.summaryEmpty')}</Text>
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[
                  [String(summary.booksFinished), t('stats.summary.books')],
                  [`${Math.round(summary.minutes / 60)} h`, t('stats.summary.minutes')],
                  [String(summary.days), t('stats.summary.days')],
                ].map(([v, k]) => (
                  <View key={k} style={{ flex: 1 }}>
                    <Text variant="headline" size={24}>{v}</Text>
                    <Text variant="caption" color="dim">{k}</Text>
                  </View>
                ))}
              </View>
              <Text variant="small" color="dim" style={{ lineHeight: 19 }}>
                {[
                  summary.bestMonth !== null ? t('stats.summary.bestMonth', { month: new Date(year, summary.bestMonth, 1).toLocaleDateString(locale, { month: 'long' }) }) : '',
                  summary.topGenre ? t('stats.summary.topGenre', { genre: summary.topGenre }) : '',
                  summary.bestDay ? t('stats.summary.bestDay', { n: summary.bestDay.minutes }) : '',
                ].filter(Boolean).join(' ')}
              </Text>
              <Button
                label={t('stats.wrap.openButton', { year })}
                variant="accent"
                size="sm"
                style={{ alignSelf: 'flex-start', marginTop: 2 }}
                onPress={() => setWrapOpen(true)}
              />
            </>
          )}
        </View>
      </Reveal>

      <Reveal i={7}>
        <View style={{ backgroundColor: c.surface2, borderRadius: 24, padding: 18, gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="title" size={15}>{t('stats.achievements')}</Text>
            <Text variant="small" color="dim">{t('stats.achievementsCount', { done: badges.filter((b) => b.done).length, total: badges.length })}</Text>
          </View>
          {badges.map((b) => (
            <View key={b.id} accessible accessibilityLabel={t('stats.achievementA11y', { title: t(`stats.achievement.${b.id}.title` as MessageKey), desc: t(`stats.achievement.${b.id}.desc` as MessageKey), done: Number(b.done), percent: Math.round(b.progress * 100) })} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="body" weight={700} size={14} color={b.done ? accent : 'text'}>{b.done ? '✓ ' : ''}{t(`stats.achievement.${b.id}.title` as MessageKey)}</Text>
                <Text variant="small" color="dim">{t(`stats.achievement.${b.id}.desc` as MessageKey)}</Text>
              </View>
              {b.done ? null : <ProgressBar value={b.progress} height={4} delay={120} />}
            </View>
          ))}
        </View>
      </Reveal>

      <Reveal i={8}>
        <Button label={t('stats.seeFinished')} variant="light" size="lg" onPress={() => nav.navigate('Collections', {})} />
      </Reveal>

      <YearWrapSheet
        open={wrapOpen}
        year={year}
        readerName={prefs.name}
        books={finishedYearBooks}
        summary={summary}
        pagesRead={pagesRead}
        onClose={() => setWrapOpen(false)}
      />
    </Screen>
  );
}
