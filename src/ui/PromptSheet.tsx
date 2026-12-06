import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

/** Pergunta um texto curto (nome de coleção, senha de PDF etc.). `Alert.prompt` só existe no iOS, por isso isto. */
export function PromptSheet({
  open,
  title,
  message,
  initial = '',
  placeholder,
  confirmLabel,
  secureTextEntry = false,
  maxLength = 40,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  message?: string;
  initial?: string;
  placeholder?: string;
  confirmLabel?: string;
  secureTextEntry?: boolean;
  maxLength?: number;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const { c } = useTheme();
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (open) setValue(initial);
  }, [open, initial]);
  const ok = value.trim().length > 0;
  const submit = () => {
    if (ok) onSubmit(secureTextEntry ? value : value.trim());
  };
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {message ? <Text variant="small" color="dim">{message}</Text> : null}
      <TextInput
        value={value}
        onChangeText={setValue}
        placeholder={placeholder}
        placeholderTextColor={c.faint}
        autoFocus
        secureTextEntry={secureTextEntry}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={maxLength}
        accessibilityLabel={title}
        onSubmitEditing={submit}
        style={{ height: 52, borderRadius: 26, paddingHorizontal: 18, backgroundColor: c.surface2, color: c.text, fontWeight: '500', fontSize: 15 }}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label={confirmLabel ?? t('common.save')} variant="accent" onPress={submit} />
        <Button label={t('common.cancel')} variant="ghost" onPress={onClose} />
      </View>
    </Sheet>
  );
}
