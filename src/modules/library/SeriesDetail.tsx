import { useMemo } from 'react';
import { View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { seriesGroups, seriesKey, seriesPosition } from '@/domain/series';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { useBooks } from '@/domain/books';

export function SeriesDetail({ book }: { book: Book }) {
  const t = useT();
  const books = useBooks();
  const key = seriesKey(book.series);
  const group = useMemo(() => key ? seriesGroups(books.filter((item) => seriesKey(item.series) === key))[0] : undefined, [books, key]);
  const { c } = useTheme();
  const nav = useNav();
  if (!group) return null;
  const position = seriesPosition(book, group);
  if (!position) return null;
  const { volume, total, sequential, next } = position;
  const count = t('library.series.shelfCount', { n: total });
  const label = volume === undefined ? count
    : sequential ? t('library.series.sequential', { volume, total })
    : t('library.series.volumeWithCount', { volume, count });
  return (
    <View style={{ backgroundColor: c.surface2, borderRadius: 16, padding: 14, gap: 6 }}>
      <Text variant="title" numberOfLines={2}>{group.name}</Text>
      <Text variant="small" color="dim">{label}</Text>
      {next ? (
        <>
          <Text variant="body">{t('library.series.next', { title: next.title })}</Text>
          <Button label={t('library.series.openNext')} onPress={() => nav.push('BookDetail', { bookId: next.id })} />
        </>
      ) : null}
    </View>
  );
}
