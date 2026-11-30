import { useState } from 'react';
import { ActivityIndicator, ScrollView, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { canHighlight, isLookupWord } from '@/data/books/selection';
import { toast } from '@/ui/Toast';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { useTheme } from '@/theme/useTheme';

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
  const { c } = useTheme();
  const [translating, setTranslating] = useState(false);
  const [translated, setTranslated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState(targetLang);
  const lookup = isLookupWord(quote);
  const highlight = canHighlight(quote) && onHighlight;

  return (
    <Sheet open onClose={onClose} title="Trecho selecionado">
      <ScrollView style={{ maxHeight: 220 }}><Text variant="small" color="dim">{quote}</Text>{translated ? <Text variant="body" style={{ marginTop: 12 }}>{translated}</Text> : null}{error ? <Text variant="small" color="accent" style={{ marginTop: 12 }}>{error}</Text> : null}</ScrollView>
      <View style={{ gap: 8 }}>
        {translating ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><ActivityIndicator color={c.dim} /><Text variant="small">Traduzindo… O primeiro uso pode baixar idiomas.</Text></View> : null}
        <Button label={translating ? 'Traduzindo…' : 'Traduzir'} variant="accent" onPress={translating ? undefined : () => {
          setError(null);
          setTranslating(true);
          void (async () => {
            try {
              const { Translation } = await import('@hzblj/expo-translation');
              const result = await Translation.translateAsync(quote, { to: language });
              setTranslated(result.text);
            } catch {
              setError('Não foi possível traduzir. Verifique a conexão para baixar os idiomas e tente novamente. A tradução precisa de uma versão instalada do Lume.');
            } finally {
              setTranslating(false);
            }
          })();
        }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(['pt', 'en', 'es', 'fr'] as const).map((lang) => <Button key={lang} label={{ pt: 'Português', en: 'Inglês', es: 'Espanhol', fr: 'Francês' }[lang]} size="sm" variant={language === lang ? 'accent' : 'ghost'} onPress={translating ? undefined : () => { setLanguage(lang); setTranslated(null); setError(null); }} />)}
        </View>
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
