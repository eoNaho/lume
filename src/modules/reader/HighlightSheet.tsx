import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import type { HighlightColor } from '@/domain/types';
import { highlightColors, highlightPalette } from '@/theme/highlights';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

const COLOR_KEYS = {
  yellow: 'reader.color.yellow',
  green: 'reader.color.green',
  blue: 'reader.color.blue',
  pink: 'reader.color.pink',
} as const;

export function HighlightSheet({ quote, initialColor, onSave, onClose }: {
  quote: string;
  initialColor: HighlightColor;
  onSave: (color: HighlightColor, text: string) => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const { c, accent } = useTheme();
  const [color, setColor] = useState(initialColor);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(false);
    try {
      await onSave(color, text.trim());
    } catch {
      setError(true);
      setSaving(false);
    }
  };

  return (
    <Sheet open onClose={saving ? () => {} : onClose} title={t('reader.highlight.title')}>
      <Text variant="small" color="dim" numberOfLines={3}>{quote}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {highlightColors.map((value) => (
          <PressableScale
            key={value}
            onPress={saving ? undefined : () => setColor(value)}
            accessibilityRole="button"
            accessibilityState={{ selected: color === value }}
            style={{ paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 2, borderColor: color === value ? accent : c.border }}
          >
            <Text variant="small">{highlightPalette[value].marker} {t(COLOR_KEYS[value])}</Text>
          </PressableScale>
        ))}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        editable={!saving}
        multiline
        maxLength={2000}
        accessibilityLabel={t('reader.highlight.note')}
        placeholder={t('reader.highlight.note')}
        placeholderTextColor={c.faint}
        style={{ minHeight: 72, color: c.text, backgroundColor: c.surface2, borderRadius: 14, padding: 12, textAlignVertical: 'top' }}
      />
      {error ? <Text variant="small" accessibilityLiveRegion="polite">{t('reader.highlight.saveError')}</Text> : null}
      <Button label={saving ? t('common.saving') : t('reader.highlight.save')} variant="accent" onPress={saving ? undefined : () => void save()} />
    </Sheet>
  );
}
