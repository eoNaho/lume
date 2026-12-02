import { useState } from 'react';
import { ActivityIndicator, ScrollView, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useT } from '@/core/i18n';
import { canHighlight, isLookupWord } from '@/data/books/selection';
import { toast } from '@/ui/Toast';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { useTheme } from '@/theme/useTheme';

const LANG_KEYS = {
  pt: 'reader.selection.lang.pt',
  en: 'reader.selection.lang.en',
  es: 'reader.selection.lang.es',
  fr: 'reader.selection.lang.fr',
} as const;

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
  const t = useT();
  const { c } = useTheme();
  const [translating, setTranslating] = useState(false);
  const [translated, setTranslated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState(targetLang);
  const lookup = isLookupWord(quote);
  const highlight = canHighlight(quote) && onHighlight;

  return (
    <Sheet open onClose={onClose} title={t('reader.selection.title')}>
      <ScrollView style={{ maxHeight: 220 }}>
        <Text variant="small" color="dim">{quote}</Text>
        {translated ? <Text variant="body" style={{ marginTop: 12 }}>{translated}</Text> : null}
        {error ? <Text variant="small" color="accent" style={{ marginTop: 12 }}>{error}</Text> : null}
      </ScrollView>
      <View style={{ gap: 8 }}>
        {translating ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <ActivityIndicator color={c.dim} />
            <Text variant="small">{t('reader.selection.translatingHint')}</Text>
          </View>
        ) : null}
        <Button
          label={translating ? t('reader.selection.translating') : t('reader.selection.translate')}
          variant="accent"
          onPress={translating ? undefined : () => {
            setError(null);
            setTranslating(true);
            void (async () => {
              try {
                const { Translation } = await import('@hzblj/expo-translation');
                const result = await Translation.translateAsync(quote, { to: language });
                setTranslated(result.text);
              } catch {
                setError(t('reader.selection.translateError'));
              } finally {
                setTranslating(false);
              }
            })();
          }}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(['pt', 'en', 'es', 'fr'] as const).map((lang) => (
            <Button
              key={lang}
              label={t(LANG_KEYS[lang])}
              size="sm"
              variant={language === lang ? 'accent' : 'ghost'}
              onPress={translating ? undefined : () => {
                setLanguage(lang);
                setTranslated(null);
                setError(null);
              }}
            />
          ))}
        </View>
        {onSpeak ? <Button label={t('reader.selection.speak')} onPress={onSpeak} /> : null}
        {lookup && onDefine ? <Button label={t('reader.selection.define')} onPress={onDefine} /> : null}
        {onFind ? <Button label={t('reader.selection.find')} onPress={onFind} /> : null}
        {highlight ? <Button label={t('reader.selection.highlight')} onPress={onHighlight} /> : null}
        <Button
          label={t('reader.selection.copy')}
          onPress={() => {
            void Clipboard.setStringAsync(quote).then(() => toast.show(t('reader.selection.copied'))).catch(() => {
              void Share.share({ message: quote }).catch(() => {});
            });
            onClose();
          }}
        />
        <Button label={t('reader.selection.send')} onPress={() => { void Share.share({ message: quote }).catch(() => {}); onClose(); }} />
      </View>
    </Sheet>
  );
}
