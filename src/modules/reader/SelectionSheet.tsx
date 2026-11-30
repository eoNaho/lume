import { Linking, Share, View } from 'react-native';
import { canHighlight, isLookupWord, translateUrl } from '@/data/books/selection';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export function SelectionSheet({
  quote,
  targetLang,
  onDefine,
  onHighlight,
  onClose,
}: {
  quote: string;
  targetLang: 'pt' | 'en' | 'es' | 'fr';
  onDefine?: () => void;
  onHighlight?: () => void;
  onClose: () => void;
}) {
  const lookup = isLookupWord(quote);
  const highlight = canHighlight(quote) && onHighlight;

  const translate = () => {
    void Linking.openURL(translateUrl(quote, targetLang)).catch(() => {
      void Share.share({ message: quote }).catch(() => {});
    });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title="Trecho selecionado">
      <Text variant="small" color="dim" numberOfLines={5}>{quote}</Text>
      <View style={{ gap: 8 }}>
        <Button label="Traduzir" variant="accent" onPress={translate} />
        {lookup && onDefine ? <Button label="Definir no dicionário" onPress={onDefine} /> : null}
        {highlight ? <Button label="Grifar" onPress={onHighlight} /> : null}
        <Button label="Copiar ou enviar" onPress={() => { void Share.share({ message: quote }).catch(() => {}); onClose(); }} />
      </View>
    </Sheet>
  );
}
