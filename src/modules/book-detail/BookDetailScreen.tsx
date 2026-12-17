import { useEffect, useMemo, useState } from 'react';
import { useScreenEdge } from '@/ui/useScreenEdge';
import { View } from 'react-native';
import { Canvas, Circle, RadialGradient, vec } from '@shopify/react-native-skia';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useT } from '@/core/i18n';
import { Slot } from '@/core/Slot';
import { events } from '@/core/events';
import { useNav, type RouteMap } from '@/core/routes';
import { useDoc } from '@/data/hooks';
import { COLL, toggleFavorite } from '@/domain/actions';
import { progressOf, statusOf, type Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { ProgressBar } from '@/ui/Progress';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { FlipIn } from '@/ui/motion';
import { haptic } from '@/ui/haptics';
import { useExtractedCoverPalette } from '@/visual-engine/generators/coverPaletteSkia';
import { Book3D } from '@/visual-engine/renderers/Book3D';
import { toVisualBook } from '@/visual-engine/types';
import { useBook } from '@/domain/books';

declare module '@/core/routes' {
  interface RouteMap {
    BookDetail: { bookId: string };
  }
}


export function BookDetailScreen() {
  const edge = useScreenEdge();
  const [moreOpen, setMoreOpen] = useState(false);
  const nav = useNav();
  const t = useT();
  const { c, accent, isLight } = useTheme();
  const { bookId } = useRoute<RouteProp<RouteMap, 'BookDetail'>>().params;
  const book = useBook(bookId);
  const visualBook = useMemo(() => (book ? toVisualBook(book) : null), [book]);
  const coverPal = useExtractedCoverPalette(
    book?.id ?? 'detail-none',
    visualBook?.coverUrl,
    visualBook?.coverRevision,
  );

  useEffect(() => {
    events.emit('book:opened', { bookId });
  }, [bookId]);

  if (!book || !visualBook) {
    return (
      <Screen>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="body" color="dim" style={{ marginTop: 24 }}>{t('bookDetail.missing')}</Text>
      </Screen>
    );
  }

  const status = statusOf(book);
  const pct = Math.round(progressOf(book) * 100);
  const audio = book?.format === 'audio';
  const cta = audio
    ? t(status === 'finished' ? 'bookDetail.listenAgain' : status === 'reading' ? 'bookDetail.continueListening' : 'bookDetail.listen')
    : t(status === 'finished' ? 'bookDetail.readAgain' : status === 'reading' ? 'bookDetail.continueReading' : 'bookDetail.start');
  const haloHex = coverPal?.dominant ?? book.cover.bg;

  return (
    <Screen glow="left">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <IconButton
          icon="heart"
          label={t(book.favorite ? 'bookDetail.removeFavorite' : 'bookDetail.addFavorite')}
          filled={!!book.favorite}
          color={book.favorite ? accent : c.text}
          onPress={() => {
            haptic.success();
            void toggleFavorite(book);
          }}
        />
      </View>

      <View style={{ alignItems: 'center', justifyContent: 'center', marginTop: 4 }}>
        {/* Halo radial sutil extraído da capa real atrás do livro 2.5D */}
        <Canvas
          pointerEvents="none"
          style={{ position: 'absolute', width: 290, height: 290 }}
        >
          <Circle cx={145} cy={145} r={145}>
            <RadialGradient
              c={vec(145, 145)}
              r={145}
              colors={[
                `${haloHex}${isLight ? '38' : '4D'}`,
                `${haloHex}14`,
                `${haloHex}00`,
              ]}
              positions={[0, 0.52, 1]}
            />
          </Circle>
        </Canvas>
        <FlipIn delay={40}>
          <Book3D book={visualBook} width={146} rotationDeg={6} interactive />
        </FlipIn>
      </View>

      <Reveal i={2} style={{ alignItems: 'center', marginTop: 18 }}>
        <Text variant="headline" size={32} align="center" numberOfLines={3}>{book.title}</Text>
        <Text variant="body" color="dim" align="center" numberOfLines={2}>{book.author}</Text>
        {book.narrator ? (
          <Text variant="small" color="dim" align="center" style={{ marginTop: 2 }}>{t('bookDetail.narratedBy', { name: book.narrator })}</Text>
        ) : null}
        {book.series || book.year ? (
          <Text variant="small" color="faint" align="center" style={{ marginTop: 4 }}>
            {[book.series ? (book.seriesIndex ? `${book.series} #${book.seriesIndex}` : book.series) : null, book.year ? String(book.year) : null].filter(Boolean).join('  ·  ')}
          </Text>
        ) : null}
        {book.tags && book.tags.length > 0 ? (
          <Text variant="small" color="faint" align="center" style={{ marginTop: 4 }}>{book.tags.map((t) => `#${t}`).join('  ')}</Text>
        ) : null}
      </Reveal>

      <Reveal i={3} style={{ flexDirection: 'row', marginTop: 18 }}>
        {[
          book.format === 'audio' ? [t('bookDetail.duration'), t('bookDetail.durationValue', { n: book.pages })] : [t('bookDetail.pages'), String(book.pages)],
          [t('bookDetail.status'), t(`bookDetail.status.${status}`)],
          [t('bookDetail.rating'), `★ ${book.rating.toFixed(1)}`],
        ].map(([k, v]) => (
          <View key={k} style={{ flex: 1, alignItems: 'center' }}>
            <Text variant="small" color="dim">{k}</Text>
            <Text variant="body" weight={700} size={15} style={{ marginTop: 4 }}>{v}</Text>
          </View>
        ))}
      </Reveal>

      <Reveal
        i={4}
        style={{
          marginTop: 22,
          marginLeft: -edge.left,
          marginRight: -edge.right,
          paddingLeft: edge.left,
          paddingRight: edge.right,
          paddingTop: 22,
          paddingBottom: 12,
          backgroundColor: c.surface,
          borderTopWidth: 1,
          borderColor: c.border,
          borderTopLeftRadius: 30,
          borderTopRightRadius: 30,
        }}
      >
        <Text variant="title">{t('bookDetail.about')}</Text>
        <Text variant="body" color="dim" style={{ marginTop: 8, lineHeight: 22 }}>{book.description}</Text>

        <View style={{ marginTop: 20, gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="body" weight={700}>{t('bookDetail.progress')}</Text>
            <Text variant="body" weight={700}>{pct}%</Text>
          </View>
          <ProgressBar value={progressOf(book)} height={10} delay={250} />
          <Text variant="small" color="dim">{t(book.format === 'audio' ? 'bookDetail.minutesOf' : 'bookDetail.pagesOf', { read: book.read, total: book.pages })}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          <Button
            label={cta}
            variant="accent"
            size="lg"
            icon="play"
            style={{ flex: 1 }}
            onPress={() => nav.navigate('Reader', { bookId: book.id })}
          />
          <IconButton
            icon="note"
            label={t('bookDetail.notes')}
            size={54}
            onPress={() => nav.navigate('Tabs', { screen: 'Notes', params: { bookId: book.id } })}
          />
        </View>
        <Slot name="detail.actions" props={{ book }} />
        <Button
          label={t(moreOpen ? 'bookDetail.lessActions' : 'bookDetail.moreActions')}
          variant="ghost"
          size="sm"
          icon={moreOpen ? 'chevronDown' : 'more'}
          style={{ alignSelf: 'center', marginTop: 10 }}
          onPress={() => setMoreOpen((open) => !open)}
        />
        {moreOpen ? <Slot name="detail.menu" props={{ book }} /> : null}
      </Reveal>
    </Screen>
  );
}
