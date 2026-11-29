import { useEffect } from 'react';
import { View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Slot } from '@/core/Slot';
import { events } from '@/core/events';
import { useNav, type RouteMap } from '@/core/routes';
import { useDoc } from '@/data/hooks';
import { COLL, toggleFavorite } from '@/domain/actions';
import { progressOf, statusOf, type Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { ProgressBar } from '@/ui/Progress';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { FlipIn } from '@/ui/motion';
import { haptic } from '@/ui/haptics';

declare module '@/core/routes' {
  interface RouteMap {
    BookDetail: { bookId: string };
  }
}

const STATUS_LABEL = { unread: 'Quero ler', reading: 'Lendo', finished: 'Lido' } as const;

export function BookDetailScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const { bookId } = useRoute<RouteProp<RouteMap, 'BookDetail'>>().params;
  const book = useDoc<Book>(COLL.books, bookId);

  useEffect(() => {
    events.emit('book:opened', { bookId });
  }, [bookId]);

  if (!book) {
    return (
      <Screen>
        <IconButton icon="arrowLeft" label="Voltar" onPress={() => nav.goBack()} />
        <Text variant="body" color="dim" style={{ marginTop: 24 }}>Este livro não está mais na biblioteca.</Text>
      </Screen>
    );
  }

  const status = statusOf(book);
  const pct = Math.round(progressOf(book) * 100);
  const cta = status === 'finished' ? 'Ler de novo' : status === 'reading' ? 'Continuar leitura' : 'Começar a ler';

  return (
    <Screen glow="left">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <IconButton icon="arrowLeft" label="Voltar" onPress={() => nav.goBack()} />
        <IconButton
          icon="heart"
          label={book.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
          filled={!!book.favorite}
          color={book.favorite ? accent : c.text}
          onPress={() => {
            haptic.success();
            void toggleFavorite(book);
          }}
        />
      </View>

      <View style={{ alignItems: 'center', marginTop: 8 }}>
        <FlipIn delay={40}>
          <Cover cover={book.cover} thumb={book.thumb} title={book.title} author={book.author} width={150} />
        </FlipIn>
      </View>

      <Reveal i={2} style={{ alignItems: 'center', marginTop: 18 }}>
        <Text variant="headline" size={32} align="center">{book.title}</Text>
        <Text variant="body" color="dim">{book.author}</Text>
        {book.series ? (
          <Text variant="small" color="accent" weight={700} style={{ marginTop: 4 }}>
            {book.series}{book.seriesIndex ? ` · Livro ${book.seriesIndex}` : ''}
          </Text>
        ) : null}
        {book.tags && book.tags.length > 0 ? (
          <Text variant="small" color="faint" align="center" style={{ marginTop: 4 }}>{book.tags.map((t) => `#${t}`).join('  ')}</Text>
        ) : null}
      </Reveal>

      <Reveal i={3} style={{ flexDirection: 'row', marginTop: 18 }}>
        {[
          ['Páginas', String(book.pages)],
          ['Status', STATUS_LABEL[status]],
          ['Nota', `★ ${book.rating.toFixed(1)}`],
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
          marginHorizontal: -22,
          paddingHorizontal: 22,
          paddingTop: 22,
          paddingBottom: 12,
          backgroundColor: c.surface,
          borderTopWidth: 1,
          borderColor: c.border,
          borderTopLeftRadius: 30,
          borderTopRightRadius: 30,
        }}
      >
        <Text variant="title">Sobre o livro</Text>
        <Text variant="body" color="dim" style={{ marginTop: 8, lineHeight: 22 }}>{book.description}</Text>

        <View style={{ marginTop: 20, gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="body" weight={700}>Progresso</Text>
            <Text variant="body" weight={700}>{pct}%</Text>
          </View>
          <ProgressBar value={progressOf(book)} height={10} delay={250} />
          <Text variant="small" color="dim">p. {book.read} de {book.pages}</Text>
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
            label="Ver minhas notas deste livro"
            size={54}
            onPress={() => nav.navigate('Tabs', { screen: 'Notes', params: { bookId: book.id } })}
          />
        </View>
        <Slot name="detail.actions" props={{ book }} />
      </Reveal>
    </Screen>
  );
}
