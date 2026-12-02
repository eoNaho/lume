import { useMemo } from 'react';
import { View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useT } from '@/core/i18n';
import { useNav, type RouteMap } from '@/core/routes';
import { useDocs } from '@/data/hooks';
import { COLL, removeWord } from '@/domain/actions';
import type { Book, VocabWord } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useBooks } from '@/domain/books';

declare module '@/core/routes' {
  interface RouteMap {
    Vocabulary: { wordId?: string };
  }
}

/** Palavras guardadas na consulta do dicionário, da mais recente para a mais antiga. */
export function VocabularyScreen() {
  const nav = useNav();
  const t = useT();
  const { wordId } = useRoute<RouteProp<RouteMap, 'Vocabulary'>>().params ?? {};
  const { c } = useTheme();
  const words = useDocs<VocabWord>(COLL.vocabulary);
  const books = useBooks();
  const list = useMemo(() => words.filter((word) => !wordId || word.id === wordId).sort((a, b) => b.createdAt - a.createdAt), [words, wordId]);
  const titleOf = (id?: string) => books.find((b) => b.id === id)?.title;

  return (
    <Screen glow="right" contentStyle={{ gap: 12 }}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="display" size={34}>{t('dictionary.vocabTitle')}</Text>
      </Reveal>
      {list.length === 0 ? (
        <Text variant="body" color="dim" style={{ marginTop: 16 }}>
          {wordId ? t('dictionary.vocabGone') : t('dictionary.vocabEmpty')}
        </Text>
      ) : null}
      {list.map((w, i) => (
        <Reveal key={w.id} i={Math.min(i, 8)}>
          <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 14, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text variant="title" size={20} style={{ flex: 1 }}>{w.word}</Text>
              <IconButton icon="close" label={t('dictionary.a11y.removeWord', { word: w.word })} tone="ghost" size={44} onPress={() => void removeWord(w.id)} />
            </View>
            <Text variant="body" color="dim">{w.definition}</Text>
            {w.context ? <Text variant="small" color="faint" numberOfLines={3}>“{w.context}”</Text> : null}
            {titleOf(w.bookId) ? <Text variant="caption" color="faint">{titleOf(w.bookId)}</Text> : null}
          </View>
        </Reveal>
      ))}
    </Screen>
  );
}
