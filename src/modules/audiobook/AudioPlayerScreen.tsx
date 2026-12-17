import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useT } from '@/core/i18n';
import { useNav, type RouteMap } from '@/core/routes';
import { formatTime } from '@/domain/audiobook';
import { useBook } from '@/domain/books';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { edgePad } from '@/ui/layout';
import { BACK_SECONDS, FORWARD_SECONDS, SPEEDS, jumpChapter, openBook, seekBy, seekGlobal, setRate, setSleep, togglePlay, usePlayer } from './player';
import { SeekBar } from './SeekBar';

declare module '@/core/routes' {
  interface RouteMap {
    AudioPlayer: { bookId: string };
  }
}

const SLEEP_MINUTES = [15, 30, 45, 60];

/**
 * Capa do audiolivro: quadrada e inteira (capa de audiolivro é quadrada; no formato de livro ela sairia cortada)
 * e sem o efeito de desgaste das capas da estante. Sem capa, um quadrado com as cores e o título do livro.
 */
function Artwork({ book, size }: { book: Book; size: number }) {
  const radius = Math.round(size * 0.06);
  if (book.thumb) {
    return (
      <Image
        source={{ uri: book.thumb }}
        resizeMode="cover"
        accessible
        accessibilityLabel={book.title}
        style={{ width: size, height: size, borderRadius: radius, backgroundColor: book.cover.bg }}
      />
    );
  }
  // cores da capa do próprio livro (exceção prevista para cores de capa)
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: book.cover.bg, padding: size * 0.1, justifyContent: 'space-between' }}>
      <Icon name="headphones" size={Math.round(size * 0.14)} color={book.cover.fg} />
      <Text variant="headline" size={Math.round(size * 0.09)} color={book.cover.fg} numberOfLines={4}>{book.title}</Text>
    </View>
  );
}

/** Botão secundário com legenda embaixo (velocidade, timer, capítulos). */
function Tool({ label, caption, icon, text, active, onPress }: { label: string; caption: string; icon?: IconName; text?: string; active?: boolean; onPress: () => void }) {
  const { c, accent } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ alignItems: 'center', gap: 6, minWidth: 80, minHeight: 44 }}>
      <View style={{ height: 44, minWidth: 56, paddingHorizontal: 12, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? accent : c.surface2 }}>
        {icon ? <Icon name={icon} size={20} color={active ? c.onAccent : c.text} /> : <Text variant="body" weight={700} color={active ? c.onAccent : c.text}>{text}</Text>}
      </View>
      <Text variant="caption" color="dim" numberOfLines={1}>{caption}</Text>
    </PressableScale>
  );
}

/** Player do audiolivro: capa, posição, controles, velocidade, capítulos e desligar sozinho. */
export function AudioPlayerScreen() {
  const { bookId } = useRoute<RouteProp<RouteMap, 'AudioPlayer'>>().params;
  const nav = useNav();
  const t = useT();
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const book = useBook(bookId);
  const s = usePlayer();
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    void openBook(bookId);
  }, [bookId]);

  // o contador do "desliga em" anda mesmo sem novidades do player
  useEffect(() => {
    if (!s.sleepAt) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [s.sleepAt]);

  if (!book) return null;

  const mine = s.bookId === bookId;
  // com o total do livro conhecido, a barra é do livro inteiro; senão, da faixa atual
  const whole = s.total !== undefined;
  const value = whole ? s.global : s.position;
  const total = whole ? (s.total ?? 0) : s.duration;
  const offset = s.global - s.position;
  const chapter = s.chapters[s.chapter];
  // a capa ocupa o que sobra: no máximo a largura útil e ~40% da altura (cabe com os controles em telas pequenas)
  const art = Math.round(Math.min(width - edgePad(insets.left) - edgePad(insets.right), height * 0.4, 380));
  const sleeping = !!s.sleepAt || s.sleepChapter !== null;
  const sleepCaption = s.sleepAt
    ? formatTime((s.sleepAt - Date.now()) / 1000)
    : s.sleepChapter !== null
      ? t('audiobook.sleepChapterShort')
      : t('audiobook.sleepShort');

  const round = (size: number, filled = false) => ({
    width: size, height: size, borderRadius: size / 2, alignItems: 'center' as const, justifyContent: 'center' as const,
    backgroundColor: filled ? accent : 'transparent',
  });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16, paddingLeft: edgePad(insets.left), paddingRight: edgePad(insets.right) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="label" color="faint">{t('audiobook.format')}</Text>
        <View style={{ width: 44 }} />
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 }}>
        <Reveal>
          <Artwork book={book} size={art} />
        </Reveal>
      </View>

      <View style={{ gap: 4, marginBottom: 8 }}>
        <Text variant="headline" numberOfLines={2}>{book.title}</Text>
        {book.author ? <Text variant="body" color="dim" numberOfLines={1}>{book.author}</Text> : null}
        {book.narrator ? <Text variant="small" color="faint" numberOfLines={1}>{t('audiobook.narratedBy', { name: book.narrator })}</Text> : null}
        {chapter ? (
          <Text variant="small" color="accent" weight={700} numberOfLines={1}>
            {chapter.title}
            {s.chapters.length > 1 ? <Text variant="small" color="faint">{`  ·  ${t('audiobook.chapterOf', { n: s.chapter + 1, total: s.chapters.length })}`}</Text> : null}
          </Text>
        ) : s.tracks > 1 ? (
          <Text variant="small" color="faint">{t('audiobook.track', { n: s.track + 1, total: s.tracks })}</Text>
        ) : null}
      </View>

      {mine && s.error === 'missing' ? (
        <View style={{ gap: 10, alignItems: 'center', paddingVertical: 24 }}>
          <Text variant="body" color="dim" align="center">{t('audiobook.missing')}</Text>
          <Button label={t('reader.missing.action')} onPress={() => nav.navigate('BookDetail', { bookId })} />
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <View>
            <SeekBar
              value={value}
              total={total}
              label={t('audiobook.position')}
              valueText={t('audiobook.positionValue', { current: formatTime(value), total: formatTime(total) })}
              onSeek={(sec) => seekGlobal(whole ? sec : offset + sec)}
              step={{ back: BACK_SECONDS, forward: FORWARD_SECONDS }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text variant="caption" color="dim">{formatTime(value)}</Text>
              <Text variant="caption" color="dim">{total ? `-${formatTime(Math.max(0, total - value))}` : '--:--'}</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <IconButton icon="prevTrack" label={t('audiobook.prevChapter')} tone="ghost" size={48} onPress={() => jumpChapter(-1)} />
            <PressableScale accessibilityLabel={t('audiobook.back', { n: BACK_SECONDS })} onPress={() => seekBy(-BACK_SECONDS)} style={round(60)}>
              <Icon name="skipBack" size={32} color={c.text} />
              <Text variant="caption" weight={800} size={9} style={{ position: 'absolute' }}>{BACK_SECONDS}</Text>
            </PressableScale>
            <PressableScale
              accessibilityLabel={t(mine && s.playing ? 'audiobook.pause' : 'audiobook.play')}
              onPress={() => {
                haptic.tap();
                if (!mine) void openBook(bookId, true);
                else togglePlay();
              }}
              style={round(80, true)}
            >
              {mine && s.loading && !s.playing ? (
                <ActivityIndicator color={c.onAccent} />
              ) : (
                <Icon name={mine && s.playing ? 'pause' : 'play'} size={32} color={c.onAccent} stroke={3} />
              )}
            </PressableScale>
            <PressableScale accessibilityLabel={t('audiobook.forward', { n: FORWARD_SECONDS })} onPress={() => seekBy(FORWARD_SECONDS)} style={round(60)}>
              <Icon name="skipForward" size={32} color={c.text} />
              <Text variant="caption" weight={800} size={9} style={{ position: 'absolute' }}>{FORWARD_SECONDS}</Text>
            </PressableScale>
            <IconButton icon="nextTrack" label={t('audiobook.nextChapter')} tone="ghost" size={48} onPress={() => jumpChapter(1)} />
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: 4 }}>
            <Tool
              text={`${s.rate}×`}
              label={t('audiobook.speed', { rate: s.rate })}
              caption={t('audiobook.speedLabel')}
              active={s.rate !== 1}
              onPress={() => setRate(SPEEDS[(SPEEDS.indexOf(s.rate as (typeof SPEEDS)[number]) + 1) % SPEEDS.length])}
            />
            <Tool icon="moon" label={t('audiobook.sleep')} caption={sleepCaption} active={sleeping} onPress={() => setSleepOpen(true)} />
            <Tool icon="list" label={t('audiobook.chapters')} caption={t('audiobook.chapters')} onPress={() => setChaptersOpen(true)} />
          </View>
        </View>
      )}

      <Sheet open={chaptersOpen} onClose={() => setChaptersOpen(false)} title={t('audiobook.chapters')}>
        {s.chapters.length ? (
          <ScrollView style={{ maxHeight: 420 }}>
            {s.chapters.map((ch, i) => (
              <PressableScale
                key={`${i}-${ch.start}`}
                accessibilityState={{ selected: i === s.chapter }}
                onPress={() => {
                  seekGlobal(ch.start);
                  setChaptersOpen(false);
                }}
                style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}
              >
                <Text variant="body" weight={i === s.chapter ? 700 : 400} color={i === s.chapter ? 'accent' : undefined} style={{ flex: 1 }} numberOfLines={2}>
                  {ch.title}
                </Text>
                <Text variant="caption" color="dim">{formatTime(ch.start)}</Text>
              </PressableScale>
            ))}
          </ScrollView>
        ) : (
          <Text variant="small" color="dim">{t('audiobook.noChapters')}</Text>
        )}
      </Sheet>

      <Sheet open={sleepOpen} onClose={() => setSleepOpen(false)} title={t('audiobook.sleep')}>
        {[
          { label: t('audiobook.sleepOff'), on: () => setSleep(null) },
          ...SLEEP_MINUTES.map((n) => ({ label: t('audiobook.sleepMinutes', { n }), on: () => setSleep(n) })),
          ...(s.chapters.length ? [{ label: t('audiobook.sleepChapter'), on: () => setSleep('chapter') }] : []),
        ].map((o) => (
          <Button
            key={o.label}
            label={o.label}
            variant="ghost"
            onPress={() => {
              o.on();
              setSleepOpen(false);
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}
