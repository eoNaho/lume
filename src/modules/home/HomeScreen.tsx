import { useMemo } from 'react';
import { View } from 'react-native';
import { Slot } from '@/core/Slot';
import { greetingKey } from '@/core/i18n';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { progressOf, statusOf, type Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { PressableScale } from '@/ui/Pressable';
import { ProgressBar } from '@/ui/Progress';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export function HomeScreen() {
  const nav = useNav();
  const t = useT();
  const { c, accent } = useTheme();
  const name = usePrefs((s) => s.prefs.name);
  const books = useDocs<Book>(COLL.books);

  const current = useMemo(
    () =>
      books
        .filter((b) => statusOf(b) === 'reading')
        .sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0))[0],
    [books],
  );
  const want = useMemo(() => books.filter((b) => statusOf(b) === 'unread').slice(0, 6), [books]);

  return (
    <Screen tabBar glow="left" contentStyle={{ gap: 14 }}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <PressableScale
          onPress={() => nav.navigate('Settings', {})}
          accessibilityLabel={t('home.openSettings')}
          style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text weight={800} size={18} color="onAccent">{name.slice(0, 1).toUpperCase()}</Text>
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text variant="title">{t(greetingKey(new Date().getHours()))}, {name}!</Text>
          <Text variant="small" color="dim">{t('home.subtitle')}</Text>
        </View>
        <Slot name="home.header" />
      </Reveal>

      {current ? (
        <Reveal i={1}>
          <View style={{ backgroundColor: c.surface2, borderRadius: 28, padding: 18, flexDirection: 'row', gap: 14 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="label" color="faint">{t('home.continueReading')}</Text>
              <Text variant="headline" numberOfLines={2}>{current.title}</Text>
              <Text variant="small" color="dim">{current.author}</Text>
              <Text variant="body" weight={700} style={{ marginTop: 8 }}>
                {t('home.pagesRead', { read: current.read, total: current.pages })}
              </Text>
              <View style={{ flex: 1 }} />
              <Button
                label={t('home.continueButton')}
                variant="light"
                size="sm"
                style={{ alignSelf: 'flex-start', marginTop: 10 }}
                onPress={() => nav.navigate('Reader', { bookId: current.id })}
              />
            </View>
            <PressableScale
              accessibilityLabel={t('home.seeDetails', { title: current.title })}
              onPress={() => nav.navigate('BookDetail', { bookId: current.id })}
            >
              <Cover cover={current.cover} thumb={current.thumb} title={current.title} author={current.author} width={104} />
            </PressableScale>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
            <View style={{ flex: 1 }}>
              <ProgressBar value={progressOf(current)} />
            </View>
            <View style={{ backgroundColor: accent, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
              <Text variant="caption" weight={800} color="onAccent">{t('common.units.percent', { n: Math.round(progressOf(current) * 100) })}</Text>
            </View>
          </View>
        </Reveal>
      ) : (
        <Reveal i={1}>
          <View style={{ backgroundColor: c.surface2, borderRadius: 28, padding: 20, gap: 6 }}>
            <Text variant="title">{books.length === 0 ? t('home.emptyTitle') : t('home.noCurrentTitle')}</Text>
            <Text variant="small" color="dim">
              {books.length === 0 ? t('home.emptyHint') : t('home.noCurrentHint')}
            </Text>
            {books.length === 0 ? (
              <Button label={t('home.openLibrary')} variant="accent" size="sm" style={{ alignSelf: 'flex-start', marginTop: 10 }} onPress={() => nav.navigate('Tabs', { screen: 'Library' })} />
            ) : null}
          </View>
        </Reveal>
      )}

      <Slot name="home.body" />

      {want.length > 0 ? (
        <Reveal i={5}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text variant="title" size={15}>{t('home.wantToRead')}</Text>
            <Button label={t('home.seeLibrary')} size="sm" onPress={() => nav.navigate('Tabs', { screen: 'Library' })} />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {want.slice(0, 4).map((b) => (
              <PressableScale
                key={b.id}
                accessibilityLabel={b.title}
                onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
              >
                <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={74} />
              </PressableScale>
            ))}
          </View>
        </Reveal>
      ) : null}
    </Screen>
  );
}
