import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { Fragment, useState, type ComponentType } from 'react';
import { Slot } from '@/core/Slot';
import { registry } from '@/core/registry';
import { moveBlock, orderBlocks } from '@/domain/homeBlocks';
import { IconButton } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { greetingKey } from '@/core/i18n';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { progressOf, statusOf, type Book } from '@/domain/types';
import { mix } from '@/theme/packs';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { PressableScale } from '@/ui/Pressable';
import { ProgressBar } from '@/ui/Progress';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useExtractedCoverPalette } from '@/visual-engine/generators/coverPaletteSkia';
import { Book3D } from '@/visual-engine/renderers/Book3D';
import { toVisualBook } from '@/visual-engine/types';
import { useBooks } from '@/domain/books';

export function HomeScreen() {
  const nav = useNav();
  const t = useT();
  const { c, accent, isLight } = useTheme();
  const name = usePrefs((s) => s.prefs.name);
  const books = useBooks();
  const prefs = usePrefs((s) => s.prefs);
  const setPrefs = usePrefs((s) => s.set);
  const [customizing, setCustomizing] = useState(false);
  const slotBlocks = registry.slot('home.body');
  const named = slotBlocks.filter((s) => s.id);
  const blocks = orderBlocks([...named.map((s) => s.id as string), 'want'], prefs.homeOrder);
  const hidden = prefs.homeHidden;
  const blockTitle = (id: string) => (id === 'want' ? t('home.wantToRead') : t(named.find((s) => s.id === id)?.titleKey ?? 'home.wantToRead'));

  const current = useMemo(
    () =>
      books
        .filter((b) => statusOf(b) === 'reading')
        .sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0))[0],
    [books],
  );
  const currentVisual = useMemo(() => (current ? toVisualBook(current) : null), [current]);
  const coverPal = useExtractedCoverPalette(
    current?.id ?? 'none',
    currentVisual?.coverUrl,
    currentVisual?.coverRevision,
  );
  // Harmoniza o cartão de leitura atual com um toque sutil da capa real, mantendo contraste AA e AMOLED limpo
  const heroCardBg = useMemo(() => {
    if (!coverPal?.dominant) return c.surface2;
    return mix(c.surface2, coverPal.dominant, isLight ? 0.14 : 0.24);
  }, [c.surface2, coverPal?.dominant, isLight]);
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

      {current && currentVisual ? (
        <Reveal i={1}>
          <View
            style={{
              backgroundColor: heroCardBg,
              borderRadius: 24,
              padding: 18,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="label" color="faint">{t('home.continueReading')}</Text>
              <Text variant="headline" numberOfLines={2}>{current.title}</Text>
              <Text variant="small" color="dim" numberOfLines={1}>{current.author}</Text>
              <Text variant="body" weight={700} style={{ marginTop: 8 }}>
                {t(current.format === 'audio' ? 'home.minutesListened' : 'home.pagesRead', { read: current.read, total: current.pages })}
              </Text>
            <View style={{ flex: 1 }} />
                <Button
                label={t(current.format === 'audio' ? 'home.listenButton' : 'home.continueButton')}
                variant="light"
                size="sm"
                style={{ alignSelf: 'flex-start', marginTop: 10 }}
                onPress={() => nav.navigate('Reader', { bookId: current.id })}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
                <View style={{ flex: 1 }}>
                  <ProgressBar value={progressOf(current)} />
                </View>
                <Text variant="caption" weight={800} color="dim">
                  {t('common.units.percent', { n: Math.round(progressOf(current) * 100) })}
                </Text>
              </View>
            </View>
            <PressableScale
              pressedScale={0.97}
              accessibilityLabel={t('home.seeDetails', { title: current.title })}
              onPress={() => nav.navigate('BookDetail', { bookId: current.id })}
              style={{ marginRight: -12, marginVertical: -12 }}
            >
              <Book3D book={currentVisual} width={96} rotationDeg={6} />
            </PressableScale>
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

      {slotBlocks.filter((s) => !s.id).map((s, i) => {
        const C = s.component as ComponentType;
        return <Fragment key={`fixed-${i}`}><C /></Fragment>;
      })}

      {blocks.filter((id) => !hidden.includes(id)).map((id) => {
        if (id !== 'want') {
          const C = slotBlocks.find((s) => s.id === id)?.component as ComponentType | undefined;
          return C ? <Fragment key={id}><C /></Fragment> : null;
        }
        return want.length > 0 ? (
        <Reveal key="want" i={5}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text variant="title" size={15}>{t('home.wantToRead')}</Text>
            <Button label={t('home.seeLibrary')} size="sm" onPress={() => nav.navigate('Tabs', { screen: 'Library' })} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 8 }}>
            {want.map((b) => (
              <PressableScale
                key={b.id}
                accessibilityLabel={b.title}
                onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
                style={{ width: 74 }}
              >
                <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={74} />
                <Text variant="caption" numberOfLines={2} style={{ marginTop: 6 }}>{b.title}</Text>
              </PressableScale>
            ))}
          </ScrollView>
        </Reveal>
        ) : null;
      })}

      <Button
        label={t('home.customize')}
        variant="ghost"
        size="sm"
        style={{ alignSelf: 'center', marginTop: 8 }}
        onPress={() => setCustomizing(true)}
      />
      <Sheet open={customizing} title={t('home.customize')} onClose={() => setCustomizing(false)}>
        <View style={{ gap: 8 }}>
          {blocks.map((id, i) => {
            const off = hidden.includes(id);
            return (
              <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingLeft: 12, borderRadius: 16, backgroundColor: c.surface2 }}>
                <Text variant="body" weight={600} style={{ flex: 1 }} color={off ? c.faint : c.text}>{blockTitle(id)}</Text>
                <IconButton icon="chevronDown" tone="ghost" label={t('home.moveDown', { title: blockTitle(id) })}
                  onPress={i < blocks.length - 1 ? () => setPrefs({ homeOrder: moveBlock(blocks, id, 1) }) : undefined} />
                <IconButton icon={off ? 'plus' : 'close'} tone="ghost" label={t(off ? 'home.show' : 'home.hide', { title: blockTitle(id) })}
                  onPress={() => setPrefs({ homeHidden: off ? hidden.filter((h) => h !== id) : [...hidden, id] })} />
              </View>
            );
          })}
        </View>
      </Sheet>
    </Screen>
  );
}
