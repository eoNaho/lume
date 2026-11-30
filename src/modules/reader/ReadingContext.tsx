import { useState } from 'react';
import { Alert, TextInput, View } from 'react-native';
import { removeReadingReminder, saveReadingReminder } from '@/domain/actions';
import { readingPlace, REMINDER_LENGTH } from '@/domain/readingReminder';
import type { Note, ReadingPosition, ReadingReminder } from '@/domain/types';
import type { ReaderTheme } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export function ReadingContext({ reminder, highlight, theme, onContinue }: {
  reminder?: ReadingReminder;
  highlight?: Note;
  theme: ReaderTheme;
  onContinue: () => void;
}) {
  return (
    <View style={{ position: 'absolute', top: 8, left: 20, right: 20, zIndex: 1, gap: 8, padding: 16, borderRadius: 20, backgroundColor: theme.chip }}>
      <Text variant="title" color={theme.fg}>Da última vez…</Text>
      {reminder ? (
        <View style={{ gap: 3 }}>
          <Text variant="caption" color={theme.sub}>{readingPlace(reminder.position)}</Text>
          <Text variant="body" color={theme.fg} numberOfLines={4}>{reminder.text}</Text>
        </View>
      ) : null}
      {highlight ? (
        <View style={{ gap: 3 }}>
          <Text variant="caption" color={theme.sub}>Último grifo · {readingPlace(highlight)}</Text>
          <Text variant="small" color={theme.fg} numberOfLines={3}>“{highlight.quote}”</Text>
        </View>
      ) : null}
      <PressableScale
        onPress={onContinue}
        style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 2 }}
      >
        <Text variant="small" weight={700} color={theme.fg}>Continuar lendo</Text>
      </PressableScale>
    </View>
  );
}

export function ReminderEditor({ bookId, reminder, position, onClose }: {
  bookId: string;
  reminder?: ReadingReminder;
  position: ReadingPosition;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const [text, setText] = useState(reminder?.text ?? '');
  const [saving, setSaving] = useState(false);

  const run = async (remove: boolean) => {
    setSaving(true);
    try {
      if (remove) await removeReadingReminder(bookId);
      else await saveReadingReminder(bookId, text, position);
      onClose();
    } catch (e) {
      Alert.alert('Não foi possível salvar a alteração', e instanceof Error ? e.message : 'Tente novamente.');
      setSaving(false);
    }
  };

  return (
    <Sheet open title={reminder ? 'Editar lembrete' : 'Deixar lembrete'} onClose={() => !saving && onClose()}>
      <Text variant="small" color="dim">{readingPlace(position)}</Text>
      <TextInput
        accessibilityLabel="Lembrete de leitura"
        placeholder="O que você quer lembrar?"
        placeholderTextColor={c.faint}
        value={text}
        onChangeText={setText}
        multiline
        editable={!saving}
        maxLength={REMINDER_LENGTH}
        textAlignVertical="top"
        style={{ minHeight: 96, maxHeight: 160, padding: 14, borderRadius: 16, color: c.text, backgroundColor: c.surface2 }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button label={saving ? 'Salvando…' : 'Salvar'} variant="accent" onPress={text.trim() && !saving ? () => void run(false) : undefined} />
        {reminder ? <Button label="Remover lembrete" variant="ghost" onPress={saving ? undefined : () => void run(true)} /> : null}
      </View>
    </Sheet>
  );
}
