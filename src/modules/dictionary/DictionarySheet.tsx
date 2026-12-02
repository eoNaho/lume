import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { events } from '@/core/events';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { useDocs } from '@/data/hooks';
import { cleanLookup } from '@/data/dictionary/words';
import { COLL, removeWord, saveWord } from '@/domain/actions';
import type { Book, VocabWord } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { lookupWord, summarize, type Outcome } from './service';

interface Picked {
  word: string;
  context?: string;
}

/** Encaixado em `reader.overlay`: ao tocar numa palavra no leitor, mostra a definição e deixa guardá-la. */
export function DictionarySheet({ book }: { book: Book }) {
  const t = useT();
  const { c } = useTheme();
  const online = usePrefs((s) => s.prefs.dictionaryOnline);
  const edition = usePrefs((s) => s.prefs.dictionaryEdition);
  const vocab = useDocs<VocabWord>(COLL.vocabulary);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [asking, setAsking] = useState(false);
  const seq = useRef(0);

  const run = (p: Picked, allowOnline: boolean) => {
    const id = ++seq.current;
    setOutcome(null);
    void lookupWord(p.word, { online: allowOnline, edition }).then((o) => {
      if (id === seq.current) setOutcome(o);
    });
  };

  useEffect(() => {
    const off = events.on('reader:word', ({ bookId, word, context }) => {
      if (bookId !== book.id) return;
      const clean = cleanLookup(word);
      if (!clean) return;
      haptic.success();
      const p = { word: clean, context };
      setPicked(p);
      setAsking(false);
      run(p, online);
    });
    return () => {
      off();
    };
    // `run` só lê `edition` e `seq`; refaz quando a preferência muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, online, edition]);

  const close = () => {
    seq.current++;
    setPicked(null);
  };

  const key = picked?.word.toLowerCase();
  const found = outcome?.kind === 'found' ? outcome.result : null;
  const saved = found ? vocab.find((w) => w.word.toLowerCase() === found.word.toLowerCase()) : undefined;

  return (
    <Sheet open={!!picked} onClose={close} title={found?.word ?? picked?.word ?? ''}>
      <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {!outcome ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ActivityIndicator color={c.dim} />
            <Text variant="small" color="dim">{t('dictionary.searching')}</Text>
          </View>
        ) : null}

        {found
          ? found.sections.map((s, i) => (
              <View key={i} style={{ gap: 6 }}>
                {s.heading ? <Text variant="label" color="faint">{s.heading}</Text> : null}
                {s.lines.map((line, j) => (
                  <Text key={j} variant="body">{found.sections.length === 1 && s.lines.length === 1 ? line : `${j + 1}. ${line}`}</Text>
                ))}
              </View>
            ))
          : null}
        {found ? <Text variant="caption" color="faint">{t('dictionary.source', { name: found.from })}</Text> : null}

        {outcome?.kind === 'none' ? (
          <View style={{ gap: 6 }}>
            <Text variant="body">{t('dictionary.notFound', { word: key ?? '' })}</Text>
            <Text variant="small" color="dim">
              {online ? t('dictionary.notFound.online') : t('dictionary.notFound.offline')}
            </Text>
          </View>
        ) : null}
        {outcome?.kind === 'error' ? <Text variant="small" color="accent">{outcome.message}</Text> : null}
      </ScrollView>

      {outcome && !found && !online && picked ? (
        <Button
          label={asking ? t('dictionary.consulting') : t('dictionary.consultOnline')}
          icon="cloud"
          variant="surface"
          onPress={() => {
            // a palavra sai do aparelho só quando a pessoa pede, nesta consulta
            setAsking(true);
            run(picked, true);
          }}
        />
      ) : null}
      {found && picked ? (
        <Button
          label={saved ? t('dictionary.savedInVocab') : t('dictionary.saveToVocab')}
          icon="bookmark"
          variant={saved ? 'accent' : 'light'}
          onPress={() => {
            if (saved) void removeWord(saved.id);
            else void saveWord({ word: found.word, definition: summarize(found), bookId: book.id, context: picked.context });
          }}
        />
      ) : null}
    </Sheet>
  );
}
