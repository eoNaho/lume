import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from './Button';
import { Sheet } from './Sheet';

/** Pergunta um texto curto (nome de coleção etc.). `Alert.prompt` só existe no iOS, por isso isto. */
export function PromptSheet({
  open,
  title,
  initial = '',
  placeholder,
  confirmLabel = 'Salvar',
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  initial?: string;
  placeholder?: string;
  confirmLabel?: string;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (open) setValue(initial);
  }, [open, initial]);
  const ok = value.trim().length > 0;
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <TextInput
        value={value}
        onChangeText={setValue}
        placeholder={placeholder}
        placeholderTextColor={c.faint}
        autoFocus
        maxLength={40}
        accessibilityLabel={title}
        onSubmitEditing={() => ok && onSubmit(value.trim())}
        style={{ height: 52, borderRadius: 26, paddingHorizontal: 18, backgroundColor: c.surface2, color: c.text, fontFamily: fonts.sans500, fontSize: 15 }}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label={confirmLabel} variant="accent" onPress={() => ok && onSubmit(value.trim())} />
        <Button label="Cancelar" variant="ghost" onPress={onClose} />
      </View>
    </Sheet>
  );
}
