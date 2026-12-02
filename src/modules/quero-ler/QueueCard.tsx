import { useMemo } from 'react';
import { View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { buildServerSearchQuery } from '@/data/discover/matchDownload';
import { useDocs } from '@/data/hooks';
import { useServer } from '@/data/server/session';
import { COLL } from '@/domain/actions';
import { pickNext, wantToRead } from '@/domain/queue';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Cover } from '@/ui/Cover';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useBooks } from '@/domain/books';

const SHOWN = 4;

/**
 * Encaixado em `home.body`: a fila "quero ler", o sorteio do próximo livro
 * e atalho direto para buscar/baixar no servidor obras salvas sem arquivo local.
 */
export function QueueCard() {
  const nav = useNav();
  const t = useT();
  const { c, accent } = useTheme();
  const books = useBooks();
  const serverConnected = useServer((s) => Boolean(s.token));
  const queue = useMemo(() => wantToRead(books), [books]);
  const nextUndownloaded = useMemo(() => queue.find((b) => !b.uri), [queue]);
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
            <PressableScale
              key={b.id}
              accessibilityLabel={t('queroLer.a11y.details', { title: b.title })}
              onPress={() => nav.navigate('BookDetail', { bookId: b.id })}
            >
              <View>
                <Cover cover={b.cover} thumb={b.thumb} title={b.title} author={b.author} width={64} />
                {!b.uri && serverConnected ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      right: 4,
                      bottom: 4,
                      paddingHorizontal: 5,
                      paddingVertical: 1,
                      borderRadius: 6,
                      backgroundColor: accent,
                    }}
                  >
                    <Text variant="caption" weight={700} size={9} color="onAccent">
                      ↓
                    </Text>
                  </View>
                ) : null}
              </View>
            </PressableScale>
          ))}
        </View>
        {queue.length > SHOWN ? (
          <Text variant="small" color="dim">{t('queroLer.more', { n: queue.length - SHOWN })}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button
            label={t('queroLer.shuffle')}
            variant="light"
            size="sm"
            onPress={() => {
              const next = pickNext(queue);
              if (next) nav.navigate('BookDetail', { bookId: next.id });
            }}
          />
          {serverConnected && nextUndownloaded ? (
            <Button
              label={t('queroLer.findOnServer')}
              variant="accent"
              size="sm"
              onPress={() =>
                nav.navigate('ServerLibrary', {
                  query: buildServerSearchQuery({
                    title: nextUndownloaded.title,
                    author: nextUndownloaded.author,
                  }),
                  tab: nextUndownloaded.libraryId ? 'catalog' : 'sources',
                })
              }
            />
          ) : null}
        </View>
      </View>
    </Reveal>
  );
}
