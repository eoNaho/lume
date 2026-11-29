import { useRef, useState } from 'react';
import { Platform, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import type { ReaderEngineProps } from '@/core/module';
import { fonts } from '@/theme/tokens';
import { Text } from '@/ui/Text';
import { pageTurn } from '@/ui/motion';

/** Texto de exemplo (fictício) para demonstrar o leitor sem depender de arquivo. */
const PAGES: string[][] = [
  [
    'Na manhã em que o mar recuou mais do que o normal, Inês desceu até a areia molhada com os sapatos na mão. O cais velho, que ninguém via havia anos, aparecia inteiro, coberto de conchas e de um silêncio estranho.',
    'Ela pensou que certas coisas só voltam quando a gente para de esperar por elas.',
    'Caminhou até o fim das tábuas e sentou, as pernas balançando sobre o vazio.',
  ],
  [
    'Lá de cima dava para ver a vila inteira: as casas baixas, o telhado azul da padaria, a torre da igreja que o pai dizia estar torta desde sempre.',
    'Inês tirou do bolso a carta que nunca tinha aberto. O papel estava macio de tanto ser dobrado e desdobrado, como o mapa de um lugar aonde ela ainda não tinha coragem de ir.',
  ],
  [
    'O vento trouxe cheiro de sal e de chuva. Ao longe, um barco pequeno voltava devagar, sem pressa nenhuma, como se o mar ainda estivesse decidindo se ia deixá-lo chegar.',
    'Ela abriu o envelope. Dentro havia uma única frase, escrita com a letra inclinada da avó, e uma chave pequena, enferrujada nas pontas.',
  ],
  [
    '“Tudo que a água leva, um dia a água devolve.”',
    'Inês fechou a mão em volta da chave e ficou ali até a maré começar a subir de novo, lenta, cobrindo as conchas uma a uma.',
  ],
];

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

export function SampleEngine({ book, fontFamily, fontSize, theme, initialPage, onPage, onHighlight, highlights }: ReaderEngineProps) {
  const [page, setPage] = useState(Math.min(initialPage, PAGES.length - 1));
  const width = useRef(1);
  const touch = useRef({ t: 0, x: 0, y: 0 });

  const go = (next: number) => {
    if (next < 0 || next >= PAGES.length || next === page) return;
    setPage(next);
    onPage(next, PAGES.length);
  };

  const family = fontFamily === 'serif' ? fonts.read : fontFamily === 'sans' ? fonts.sans500 : MONO;

  // Toque curto vira página (35% esquerdo volta, o resto avança); pressão longa no texto vira grifo.
  const onStart = (e: GestureResponderEvent) => {
    touch.current = { t: Date.now(), x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  };
  const onEnd = (e: GestureResponderEvent) => {
    const { t, x, y } = touch.current;
    const quick = Date.now() - t < 280;
    const still = Math.abs(e.nativeEvent.pageX - x) < 10 && Math.abs(e.nativeEvent.pageY - y) < 10;
    if (!quick || !still) return;
    go(e.nativeEvent.pageX / width.current < 0.35 ? page - 1 : page + 1);
  };

  return (
    <View
      style={{ flex: 1 }}
      onLayout={(e: LayoutChangeEvent) => (width.current = e.nativeEvent.layout.width)}
      onTouchStart={onStart}
      onTouchEnd={onEnd}
    >
      <Animated.View key={page} entering={pageTurn} style={{ paddingHorizontal: 28, paddingTop: 26 }}>
        {page === 0 ? (
          <Text style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 36, color: theme.fg, marginBottom: 6 }}>
            {book.id === 'b1' ? 'O que a água devolve' : book.title}
          </Text>
        ) : null}
        {PAGES[page].map((p) => {
          const marked = highlights.includes(p);
          return (
            <Text
              key={p}
              onLongPress={() => onHighlight?.(p, page + 1)}
              style={{
                fontFamily: family,
                fontSize,
                lineHeight: Math.round(fontSize * 1.62),
                color: theme.fg,
                marginTop: 14,
                backgroundColor: marked ? theme.highlight : undefined,
              }}
            >
              {p}
            </Text>
          );
        })}
      </Animated.View>
    </View>
  );
}

export const SAMPLE_PAGE_COUNT = PAGES.length;
