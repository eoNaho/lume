import { useMemo, useState } from 'react';
import { useT } from '@/core/i18n';
import { ScrollView, TextInput, View } from 'react-native';
import { removeSmartShelf, saveSmartShelf } from '@/domain/actions';
import { normalizeShelfFilter, shelfPredicate } from '@/domain/shelves';
import type { Book, ShelfFilter, SmartShelf } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

const formatChoices = [['EPUB', 'epub'], ['PDF', 'pdf'], ['CBZ', 'cbz'], ['TXT', 'txt']] as const;
const ratingChoices = [['1+', 1], ['2+', 2], ['3+', 3], ['4+', 4], ['5', 5]] as const;

function FilterChoices<T extends string | number>({ label, value, choices, onChange }: {
  label: string;
  value: T | undefined;
  choices: readonly (readonly [string, T])[];
  onChange: (value?: T) => void;
}) {
  const { c, accent } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="small" weight={700}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {([[t('explore.smart.any'), undefined], ...choices] as const).map(([name, choice]) => {
          const selected = choice === value;
          return (
            <PressableScale key={name} onPress={() => onChange(choice)} accessibilityRole="button"
              accessibilityLabel={`${label}: ${name}`} accessibilityState={{ selected }}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 22, backgroundColor: selected ? accent : c.surface2 }}>
              <Text variant="small" color={selected ? c.onAccent : c.text}>{name}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export function SmartShelfEditor({ shelf, books, onClose, onSaved, onDeleted }: {
  shelf?: SmartShelf;
  books: readonly Book[];
  onClose: () => void;
  onSaved: (shelf: SmartShelf) => void;
  onDeleted: () => void;
}) {
  const { c } = useTheme();
  const t = useT();
  const statusChoices = [[t('explore.smart.unread'), 'unread'], [t('explore.smart.reading'), 'reading'], [t('explore.smart.finished'), 'finished']] as const;
  const [name, setName] = useState(shelf?.name ?? '');
  const [filter, setFilter] = useState(() => normalizeShelfFilter(shelf?.filter));
  const [busy, setBusy] = useState(false);
  const [verifyDelete, setVerifyDelete] = useState(false);
  const [error, setError] = useState('');
  const predicate = useMemo(() => shelfPredicate(filter), [filter]);
  const count = useMemo(() => books.filter(predicate).length, [books, predicate]);
  const ready = !!name.trim() && Object.keys(normalizeShelfFilter(filter)).length > 0;

  const update = <K extends keyof ShelfFilter>(key: K, value: ShelfFilter[K]) => {
    setFilter((current) => ({ ...current, [key]: value }));
    setError('');
  };
  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try { onSaved(await saveSmartShelf(name, filter, shelf?.id)); }
    catch (err) { setError(err instanceof Error ? err.message : t('explore.smart.saveError')); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!shelf || busy) return;
    setBusy(true);
    try { await removeSmartShelf(shelf.id); onDeleted(); }
    catch { setError(t('explore.smart.deleteError')); }
    finally { setBusy(false); }
  };

  const field = (label: string, value: string, change: (value: string) => void, maxLength: number) => (
    <View style={{ gap: 6 }}>
      <Text variant="small" weight={700}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholder={label === t('explore.smart.name') ? t('explore.smart.namePlaceholder') : t('explore.smart.any')}
        placeholderTextColor={c.faint}
        value={value}
        onChangeText={change}
        editable={!busy}
        maxLength={maxLength}
        style={{ minHeight: 46, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.surface2, color: c.text }}
      />
    </View>
  );

  return (
    <Sheet open onClose={() => { if (!busy) onClose(); }} title={verifyDelete ? t('explore.smart.deleteTitle') : shelf ? t('explore.smart.editTitle') : t('explore.smart.newTitle')}>
      {verifyDelete ? (
        <>
          <Text variant="body">{t('explore.smart.deleteHint')}</Text>
          <Button label={t('explore.smart.delete')} variant="accent" onPress={busy ? undefined : () => void remove()} />
          <Button label={t('explore.smart.keep')} variant="ghost" onPress={busy ? undefined : () => setVerifyDelete(false)} />
        </>
      ) : (
        <>
          <ScrollView style={{ flexShrink: 1, flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            {field(t('explore.smart.name'), name, setName, 60)}
            {field(t('explore.smart.genre'), filter.genre ?? '', (value) => update('genre', value), 100)}
            {field(t('explore.smart.tag'), filter.tag ?? '', (value) => update('tag', value), 100)}
            {field(t('explore.smart.series'), filter.series ?? '', (value) => update('series', value), 100)}
            <FilterChoices label={t('explore.smart.status')} value={filter.status} choices={statusChoices} onChange={(value) => update('status', value)} />
            <FilterChoices label={t('explore.smart.format')} value={filter.format} choices={formatChoices} onChange={(value) => update('format', value)} />
            <FilterChoices label={t('explore.smart.rating')} value={filter.minRating} choices={ratingChoices} onChange={(value) => update('minRating', value)} />
          </ScrollView>
          <Text variant="small" color="dim" accessibilityLiveRegion="polite">
            {t('explore.smart.count', { n: count })}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button label={busy ? t('explore.smart.saving') : t('explore.smart.save')} variant="accent" onPress={ready && !busy ? () => void submit() : undefined} />
            {shelf ? <Button label={t('common.delete')} variant="ghost" onPress={busy ? undefined : () => setVerifyDelete(true)} /> : null}
          </View>
        </>
      )}
      {error ? <Text variant="small" accessibilityLiveRegion="polite">{error}</Text> : null}
    </Sheet>
  );
}
