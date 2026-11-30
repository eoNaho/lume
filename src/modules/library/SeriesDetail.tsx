import { useMemo } from 'react';
import { View } from 'react-native';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { seriesGroups, seriesKey, seriesPosition } from '@/domain/series';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

export function SeriesDetail({ book }: { book: Book }) {
  const books = useDocs<Book>(COLL.books);
  const key = seriesKey(book.series);
  const group = useMemo(() => key ? seriesGroups(books.filter((item) => seriesKey(item.series) === key))[0] : undefined, [books, key]);
  const { c } = useTheme();
  const nav = useNav();
  if (!group) return null;
  const position = seriesPosition(book, group);
  if (!position) return null;
  const { volume, total, sequential, next } = position;
  const count = total === 1 ? '1 livro na estante' : `${total} livros na estante`;
  const label = volume === undefined ? count
    : sequential ? `Livro ${volume} de ${total} na estante`
    : `Volume ${volume} · ${count}`;
  return (
    <View style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 14, gap: 6 }}>
      <Text variant="title">{group.name}</Text>
      <Text variant="small" color="dim">{label}</Text>
      {next ? (
        <>
          <Text variant="body">Próximo na estante: {next.title}</Text>
          <Button label="Abrir próximo livro" onPress={() => nav.push('BookDetail', { bookId: next.id })} />
        </>
      ) : null}
    </View>
  );
}
