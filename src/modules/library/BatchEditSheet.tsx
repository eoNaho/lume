import { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useLocale, useT } from '@/core/i18n';
import { useDocs } from '@/data/hooks';
import { COLL } from '@/domain/actions';
import type { BookBatchAction } from '@/domain/bookBatch';
import { collectionPath } from '@/domain/collections';
import { parseTags } from '@/domain/tags';
import type { Collection } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

type Step = 'actions' | BookBatchAction['kind'];
export function BatchEditSheet({ count, busy, onClose, onApply }: {
  count: number;
  busy: boolean;
  onClose: () => void;
  onApply: (action: BookBatchAction) => void;
}) {
  const { c } = useTheme();
  const t = useT();
  const locale = useLocale();
  const all = useDocs<Collection>(COLL.collections);
  const [step, setStep] = useState<Step>('actions');
  const [input, setInput] = useState('');
  const folders = useMemo(() => {
    const map = new Map(all.map((col) => [col.id, col]));
    return all.map((col) => ({ id: col.id, name: collectionPath(map, col.id).map((item) => item.name).join(' / ') }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [all, locale]);
  const [folderId, setFolderId] = useState<string>();
  const closeOrBack = () => {
    if (busy) return;
    if (step === 'actions') onClose();
    else { setInput(''); setFolderId(undefined); setStep('actions'); }
  };
  const actionButton = (label: string, action: BookBatchAction, disabled = false) => (
    <Button label={label} onPress={busy || disabled ? undefined : () => onApply(action)} />
  );

  return (
    <Sheet open onClose={closeOrBack} title={t(`library.batch.title.${step}`)}>
      <Text variant="small" color="dim" accessibilityLiveRegion="polite">
        {busy ? t('library.batch.applying') : t('library.selection.count', { n: count })}
      </Text>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {step === 'actions' ? (
          (['author', 'series', 'genre', 'tags', 'collection', 'favorite', 'queue', 'delete'] as const).map((item) => (
            <Button key={item} label={t(`library.batch.title.${item}`)} variant={item === 'delete' ? 'ghost' : 'surface'}
              onPress={busy ? undefined : () => setStep(item)} />
          ))
        ) : null}
        {step === 'genre' || step === 'tags' || step === 'author' || step === 'series' ? (
          <>
            <TextInput
              accessibilityLabel={t(step === 'genre' ? 'library.batch.newGenre' : step === 'author' ? 'library.batch.newAuthor' : step === 'series' ? 'library.batch.newSeries' : 'library.batch.tagsPlaceholder')}
              placeholder={t(step === 'genre' ? 'library.batch.newGenre' : step === 'author' ? 'library.batch.newAuthor' : step === 'series' ? 'library.batch.newSeries' : 'library.batch.tagsPlaceholder')}
              placeholderTextColor={c.faint}
              value={input}
              editable={!busy}
              onChangeText={setInput}
              maxLength={step === 'genre' ? 60 : 300}
              style={{ minHeight: 48, backgroundColor: c.surface2, paddingHorizontal: 14, borderRadius: 14, color: c.text }}
            />
            {step === 'genre' || step === 'author' || step === 'series' ? actionButton(t('common.save'), { kind: step, value: input }, !input.trim()) : (
              <>
                {actionButton(t('library.batch.addTags'), { kind: 'tags', value: input, include: true }, !parseTags(input).length)}
                {actionButton(t('library.batch.removeTags'), { kind: 'tags', value: input, include: false }, !parseTags(input).length)}
              </>
            )}
          </>
        ) : null}
        {step === 'collection' ? (
          folders.length ? folders.map((folder) => (
            <Button key={folder.id} label={folder.name} variant={folder.id === folderId ? 'accent' : 'surface'}
              onPress={busy ? undefined : () => setFolderId(folder.id)} />
          )) : <Text variant="small" color="dim">{t('library.batch.noCollections')}</Text>
        ) : null}
        {step === 'favorite' ? (
          <>
            {actionButton(t('library.batch.addFavorite'), { kind: 'favorite', value: true })}
            {actionButton(t('library.batch.removeFavorite'), { kind: 'favorite', value: false })}
          </>
        ) : null}
        {step === 'queue' ? (
          <>
            <Text variant="small" color="dim">{t('library.batch.queueHint')}</Text>
            {actionButton(t('library.batch.addQueue'), { kind: 'queue', value: true })}
            {actionButton(t('library.batch.removeQueue'), { kind: 'queue', value: false })}
          </>
        ) : null}
        {step === 'delete' ? (
          <>
            <Text variant="body">{t('library.batch.deleteWarning')}</Text>
            <Button label={t('library.batch.deleteSelected')} variant="accent" onPress={busy ? undefined : () => onApply({ kind: 'delete' })} />
          </>
        ) : null}
      </ScrollView>
      {step === 'collection' && folderId && folders.some(({ id }) => id === folderId) ? (
        <View style={{ gap: 8 }}>
          {actionButton(t('library.batch.addToCollection'), { kind: 'collection', id: folderId, include: true })}
          {actionButton(t('library.batch.removeFromCollection'), { kind: 'collection', id: folderId, include: false })}
        </View>
      ) : null}
      <Button label={t(step === 'actions' ? 'common.close' : 'library.batch.backToActions')} variant="ghost" onPress={busy ? undefined : closeOrBack} />
    </Sheet>
  );
}
