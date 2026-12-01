import { useMemo } from 'react';
import { View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import { pickNext, wantToRead } from '@/domain/queue';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

const SHOWN = 4;

/** Encaixado em `home.body`: a fila "quero ler" e o sorteio do próximo livro. Some quando a fila está vazia. */
export function QueueCard() {
  const nav = useNav();
  const t = useT();
  const { c } = useTheme();
  const books = useDocs<Book>(COLL.books);
  const queue = useMemo(() => wantToRead(books), [books]);
  if (!queue.length) return null;

  return (
    <Reveal i={4}>
      <View style={{ backgroundColor: c.surface2, borderRadius: 24, padding: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="title" size={17}>{t('queroLer.title')}</Text>
          <Text variant="small" color="dim">{t('common.units.book', { n: queue.length })}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {queue.slice(0, SHOWN).map((b) => (
            <PressableScale key={b.id} accessibilityLabel={t('queroLer.a11y.details', { title: b.title })} onPress={() => nav.navigate('BookDetail', { bookId: b.id })}>
              <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={64} />
            </PressableScale>
          ))}
        </View>
        {queue.length > SHOWN ? <Text variant="small" color="dim">{t('queroLer.more', { n: queue.length - SHOWN })}</Text> : null}
        <Button
          label={t('queroLer.shuffle')}
          variant="light"
          size="sm"
          style={{ alignSelf: 'flex-start' }}
          onPress={() => {
            const next = pickNext(queue);
            if (next) nav.navigate('BookDetail', { bookId: next.id });
          }}
        />
      </View>
    </Reveal>
  );
}
