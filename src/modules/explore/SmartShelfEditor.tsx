import { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { removeSmartShelf, saveSmartShelf } from '@/domain/actions';
import { normalizeShelfFilter, shelfPredicate } from '@/domain/shelves';
import type { Book, ShelfFilter, SmartShelf } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

const statusChoices = [
  ['Quero ler', 'unread'], ['Lendo', 'reading'], ['Lidos', 'finished'],
] as const;
const formatChoices = [['EPUB', 'epub'], ['PDF', 'pdf'], ['CBZ', 'cbz'], ['TXT', 'txt']] as const;
const ratingChoices = [['1+', 1], ['2+', 2], ['3+', 3], ['4+', 4], ['5', 5]] as const;

function FilterChoices<T extends string | number>({ label, value, choices, onChange }: {
  label: string;
  value: T | undefined;
  choices: readonly (readonly [string, T])[];
  onChange: (value?: T) => void;
}) {
  const { c, accent } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="small" weight={700}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {([['Qualquer', undefined], ...choices] as const).map(([name, choice]) => {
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
    catch (err) { setError(err instanceof Error ? err.message : 'Não consegui salvar a prateleira.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!shelf || busy) return;
    setBusy(true);
    try { await removeSmartShelf(shelf.id); onDeleted(); }
    catch { setError('Não consegui apagar a prateleira.'); }
    finally { setBusy(false); }
  };

  const field = (label: string, value: string, change: (value: string) => void, maxLength: number) => (
    <View style={{ gap: 6 }}>
      <Text variant="small" weight={700}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholder={label === 'Nome' ? 'Nome da prateleira' : 'Qualquer'}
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
    <Sheet open onClose={() => { if (!busy) onClose(); }} title={verifyDelete ? 'Apagar prateleira?' : shelf ? 'Editar prateleira' : 'Nova prateleira'}>
      {verifyDelete ? (
        <>
          <Text variant="body">Apenas o filtro salvo será apagado. Os livros continuam na estante.</Text>
          <Button label="Apagar prateleira" variant="accent" onPress={busy ? undefined : () => void remove()} />
          <Button label="Manter prateleira" variant="ghost" onPress={busy ? undefined : () => setVerifyDelete(false)} />
        </>
      ) : (
        <>
          <ScrollView style={{ flexShrink: 1, flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            {field('Nome', name, setName, 60)}
            {field('Gênero', filter.genre ?? '', (value) => update('genre', value), 100)}
            {field('Tag', filter.tag ?? '', (value) => update('tag', value), 100)}
            {field('Série', filter.series ?? '', (value) => update('series', value), 100)}
            <FilterChoices label="Status" value={filter.status} choices={statusChoices} onChange={(value) => update('status', value)} />
            <FilterChoices label="Formato" value={filter.format} choices={formatChoices} onChange={(value) => update('format', value)} />
            <FilterChoices label="Nota mínima" value={filter.minRating} choices={ratingChoices} onChange={(value) => update('minRating', value)} />
          </ScrollView>
          <Text variant="small" color="dim" accessibilityLiveRegion="polite">
            {count} {count === 1 ? 'livro combina' : 'livros combinam'} com os filtros.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button label={busy ? 'Salvando…' : 'Salvar prateleira'} variant="accent" onPress={ready && !busy ? () => void submit() : undefined} />
            {shelf ? <Button label="Apagar" variant="ghost" onPress={busy ? undefined : () => setVerifyDelete(true)} /> : null}
          </View>
        </>
      )}
      {error ? <Text variant="small" accessibilityLiveRegion="polite">{error}</Text> : null}
    </Sheet>
  );
}
