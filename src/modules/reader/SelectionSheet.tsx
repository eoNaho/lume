import { Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { canHighlight, isLookupWord } from '@/data/books/selection';
import { toast } from '@/ui/Toast';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { openTranslate } from './translate';

export function SelectionSheet({
  quote,
  targetLang,
  onDefine,
  onHighlight,
  onFind,
  onSpeak,
  onClose,
}: {
  quote: string;
  targetLang: 'pt' | 'en' | 'es' | 'fr';
  onDefine?: () => void;
  onHighlight?: () => void;
  onFind?: () => void;
  onSpeak?: () => void;
  onClose: () => void;
}) {
  const lookup = isLookupWord(quote);
  const highlight = canHighlight(quote) && onHighlight;

  return (
    <Sheet open onClose={onClose} title="Trecho selecionado">
      <Text variant="small" color="dim" numberOfLines={5}>{quote}</Text>
      <View style={{ gap: 8 }}>
        <Button label="Traduzir" variant="accent" onPress={() => { void openTranslate(quote, targetLang); onClose(); }} />
        {onSpeak ? <Button label="Ouvir trecho" onPress={onSpeak} /> : null}
        {lookup && onDefine ? <Button label="Definir no dicionário" onPress={onDefine} /> : null}
        {onFind ? <Button label="Procurar no livro" onPress={onFind} /> : null}
        {highlight ? <Button label="Grifar" onPress={onHighlight} /> : null}
        <Button
          label="Copiar"
          onPress={() => {
            void Clipboard.setStringAsync(quote).then(() => toast.show('Copiado.')).catch(() => {
              void Share.share({ message: quote }).catch(() => {});
            });
            onClose();
          }}
        />
        <Button label="Enviar" onPress={() => { void Share.share({ message: quote }).catch(() => {}); onClose(); }} />
      </View>
    </Sheet>
  );
}
