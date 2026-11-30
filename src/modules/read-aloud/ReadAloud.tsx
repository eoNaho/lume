import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { events } from '@/core/events';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { edgePad, FLOAT_MARGIN } from '@/ui/layout';
import type { ReaderTools } from '@/core/module';
import { usePrefs } from '@/core/prefs';
import { chunkSpeech } from '@/data/books/speech';
import type { Book } from '@/domain/types';
import { Button, IconButton } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { startSpeaking, stopSpeaking, useSpeech } from './runner';

const RATES = [0.8, 1, 1.25, 1.5];
const TIMERS = [0, 15, 30, 60];
const LANGS = [
  { id: 'pt-BR', label: 'PT' },
  { id: 'en-US', label: 'EN' },
  { id: 'es-ES', label: 'ES' },
  { id: 'fr-FR', label: 'FR' },
];

const indexOf = <T,>(list: T[], v: T) => Math.max(0, list.indexOf(v));

/** Encaixado em `reader.overlay`: botão e folha de controles da leitura em voz alta. Só aparece se o motor sabe entregar texto. */
export function ReadAloud({ book, tools }: { book: Book; tools: ReaderTools | null }) {
  const insets = useSafeAreaInsets();
  const rate = usePrefs((s) => s.prefs.ttsRate);
  const language = usePrefs((s) => s.prefs.ttsLanguage);
  const set = usePrefs((s) => s.set);
  const speaking = useSpeech((s) => s.speaking);
  const [open, setOpen] = useState(false);
  const [timer, setTimer] = useState(0);
  const [busy, setBusy] = useState(false);

  // ao sair do leitor (ou trocar de livro) a voz para
  useEffect(() => () => stopSpeaking(), [book.id]);

  useEffect(() => {
    const off = events.on('reader:speak', ({ text }) => {
      const chunks = chunkSpeech(text);
      if (!chunks.length) return;
      startSpeaking(chunks, { language, rate });
    });
    return () => {
      off();
    };
  }, [language, rate]);

  const readAloud = tools?.readAloud;
  if (!readAloud) return null;

  const start = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const chunks = chunkSpeech(await readAloud());
      if (!chunks.length) {
        toast.show('Não achei texto para ler aqui. PDFs escaneados não têm texto.');
        return;
      }
      setOpen(false);
      startSpeaking(chunks, { language, rate, sleepMin: timer || undefined });
    } catch {
      toast.show('Não consegui preparar o texto para leitura em voz alta.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <View style={{ position: 'absolute', right: edgePad(insets.right, FLOAT_MARGIN), bottom: insets.bottom + 96 }}>
        <IconButton
          icon={speaking ? 'close' : 'play'}
          label={speaking ? 'Leitura em voz alta ativa, abrir controles' : 'Ler em voz alta'}
          tone={speaking ? 'accent' : 'surface'}
          onPress={() => setOpen(true)}
        />
      </View>

      <Sheet open={open} onClose={() => setOpen(false)} title="Ler em voz alta">
        <Text variant="small" color="dim">Começa de onde você está e continua pelos próximos capítulos no EPUB ou até o fim da página no PDF.</Text>

        <View style={{ gap: 8 }}>
          <Text variant="label" color="faint">Velocidade</Text>
          <Segmented width={288} options={RATES.map((r) => `${r}×`)} index={indexOf(RATES, rate)} onChange={(i) => set({ ttsRate: RATES[i] })} />
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="label" color="faint">Idioma da voz</Text>
          <Segmented width={288} options={LANGS.map((l) => l.label)} index={Math.max(0, LANGS.findIndex((l) => l.id === language))} onChange={(i) => set({ ttsLanguage: LANGS[i].id })} />
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="label" color="faint">Desligar sozinho</Text>
          <Segmented width={288} options={TIMERS.map((m) => (m ? `${m} min` : 'Não'))} index={indexOf(TIMERS, timer)} onChange={(i) => setTimer(TIMERS[i])} />
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label={busy ? 'Preparando…' : speaking ? 'Recomeçar daqui' : 'Ler daqui'} variant="accent" icon="play" onPress={() => void start()} />
          {speaking ? <Button label="Parar" variant="surface" onPress={() => { stopSpeaking(); setOpen(false); }} /> : null}
        </View>
        <Text variant="caption" color="faint">
          A voz é a do sistema. Se o idioma não soar certo, instale a voz nas configurações de texto para fala do aparelho.
        </Text>
      </Sheet>
    </>
  );
}
