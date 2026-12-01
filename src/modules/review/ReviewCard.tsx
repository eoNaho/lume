import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import { setReview } from '@/domain/actions';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

const MAX = 4000;

/** Encaixado em `detail.actions`: a resenha pessoal do livro. */
export function ReviewCard({ book }: { book: Book }) {
  const { c } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const edit = () => {
    setDraft(book.review ?? '');
    setOpen(true);
  };

  return (
    <View style={{ marginTop: 14, backgroundColor: c.surface2, borderRadius: 20, padding: 14, gap: 10 }}>
      <Text variant="label" color="faint">{t('review.title')}</Text>
      {book.review ? <Text variant="body" style={{ lineHeight: 24 }}>{book.review}</Text> : <Text variant="small" color="dim">{t('review.empty')}</Text>}
      <Button label={book.review ? t('review.edit') : t('review.write')} size="sm" style={{ alignSelf: 'flex-start' }} onPress={edit} />

      <Sheet open={open} onClose={() => setOpen(false)} title={t('review.sheetTitle')}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          maxLength={MAX}
          placeholder={t('review.placeholder')}
          placeholderTextColor={c.faint}
          accessibilityLabel={t('review.inputA11y')}
          textAlignVertical="top"
          style={{ minHeight: 160, maxHeight: 280, borderRadius: 20, padding: 16, backgroundColor: c.surface2, color: c.text, fontSize: 15, lineHeight: 22 }}
        />
        <Text variant="caption" color="faint" align="right">{t('review.counter', { n: draft.length, max: MAX })}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            label={t('common.save')}
            variant="accent"
            onPress={() => {
              void setReview(book, draft);
              setOpen(false);
            }}
          />
          <Button label={t('common.cancel')} variant="ghost" onPress={() => setOpen(false)} />
        </View>
      </Sheet>
    </View>
  );
}
