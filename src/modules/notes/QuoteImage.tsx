import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Alert, Share, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import type { Book, Note } from '@/domain/types';
import { Cover } from '@/ui/Cover';
import { Text } from '@/ui/Text';
import { quoteToShareText } from './markdown';
import { CARD_EXPORT_W, CARD_H, CARD_W, clipQuote, quoteFontSize } from './quoteCard';

/** A imagem em si. As cores vêm da capa do livro (exceção prevista: cores de capa), não do tema do app. */
function QuoteCard({ note, book }: { note: Note; book?: Book }) {
  const bg = book?.cover.bg ?? '#1E2633';
  const fg = book?.cover.fg ?? '#E9E2D6';
  const quote = clipQuote(note.quote);
  return (
    <View collapsable={false} style={{ width: CARD_W, height: CARD_H, backgroundColor: bg, padding: 28, justifyContent: 'space-between' }}>
      <Text variant="display" size={64} color={fg} style={{ opacity: 0.5, lineHeight: 64, height: 40 }}>“</Text>
      <Text variant="headline" size={quoteFontSize(quote.length)} color={fg} style={{ lineHeight: Math.round(quoteFontSize(quote.length) * 1.4) }}>
        {quote}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {book ? <Cover cover={book.cover} thumb={book.thumb} title={book.title} author={book.author} width={44} /> : null}
        <View style={{ flex: 1 }}>
          <Text variant="body" weight={700} color={fg} numberOfLines={2}>{book?.title ?? 'Livro'}</Text>
          {book?.author ? <Text variant="small" color={fg} style={{ opacity: 0.7 }} numberOfLines={1}>{book.author}</Text> : null}
        </View>
        <Text variant="caption" weight={700} color={fg} style={{ opacity: 0.55 }}>Lume</Text>
      </View>
    </View>
  );
}

/**
 * Gera a citação como imagem e abre o compartilhamento do sistema. O cartão é desenhado fora da tela,
 * fotografado em alta resolução e descartado. Se algo falhar, cai no compartilhamento de texto.
 * Devolve `share` e o `host` (um elemento a pôr em qualquer lugar da tela).
 */
export function useQuoteImage(): { share: (note: Note, book?: Book) => void; host: ReactNode } {
  const [job, setJob] = useState<{ note: Note; book?: Book } | null>(null);
  const ref = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (!job) return;
    let alive = true;
    void (async () => {
      try {
        // espera o cartão desenhar (e a capa carregar) antes de fotografar
        await new Promise((r) => setTimeout(r, 250));
        if (!(await Sharing.isAvailableAsync())) throw new Error('Compartilhar não está disponível neste aparelho.');
        const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile', width: CARD_EXPORT_W });
        if (alive) await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartilhar citação', UTI: 'public.png' });
      } catch (e) {
        if (alive) {
          Alert.alert('Não deu para gerar a imagem', e instanceof Error ? e.message : String(e), [
            { text: 'Fechar', style: 'cancel' },
            { text: 'Enviar como texto', onPress: () => void Share.share({ message: quoteToShareText(job.note, job.book) }).catch(() => {}) },
          ]);
        }
      } finally {
        if (alive) setJob(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [job]);

  return {
    share: (note, book) => setJob((cur) => cur ?? { note, book }),
    host: job ? (
      <View pointerEvents="none" style={{ position: 'absolute', left: -CARD_W * 3, top: 0 }}>
        <View ref={ref} collapsable={false}>
          <QuoteCard note={job.note} book={job.book} />
        </View>
      </View>
    ) : null,
  };
}
