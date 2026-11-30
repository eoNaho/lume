import { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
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
const titles: Record<Step, string> = {
  actions: 'Editar seleção', genre: 'Alterar gênero', tags: 'Editar tags',
  collection: 'Editar coleção', favorite: 'Favoritos', queue: 'Fila de leitura', delete: 'Apagar livros',
};

export function BatchEditSheet({ count, busy, onClose, onApply }: {
  count: number;
  busy: boolean;
  onClose: () => void;
  onApply: (action: BookBatchAction) => void;
}) {
  const { c } = useTheme();
  const all = useDocs<Collection>(COLL.collections);
  const [step, setStep] = useState<Step>('actions');
  const [input, setInput] = useState('');
  const folders = useMemo(() => {
    const map = new Map(all.map((col) => [col.id, col]));
    return all.map((col) => ({ id: col.id, name: collectionPath(map, col.id).map((item) => item.name).join(' / ') }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [all]);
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
    <Sheet open onClose={closeOrBack} title={titles[step]}>
      <Text variant="small" color="dim" accessibilityLiveRegion="polite">
        {busy ? 'Aplicando alterações…' : `${count} ${count === 1 ? 'livro selecionado' : 'livros selecionados'}`}
      </Text>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {step === 'actions' ? (
          (['genre', 'tags', 'collection', 'favorite', 'queue', 'delete'] as const).map((item) => (
            <Button key={item} label={titles[item]} variant={item === 'delete' ? 'ghost' : 'surface'}
              onPress={busy ? undefined : () => setStep(item)} />
          ))
        ) : null}
        {step === 'genre' || step === 'tags' ? (
          <>
            <TextInput
              accessibilityLabel={step === 'genre' ? 'Novo gênero' : 'Tags separadas por vírgula'}
              placeholder={step === 'genre' ? 'Novo gênero' : 'Tags separadas por vírgula'}
              placeholderTextColor={c.faint}
              value={input}
              editable={!busy}
              onChangeText={setInput}
              maxLength={step === 'genre' ? 60 : 300}
              style={{ minHeight: 48, backgroundColor: c.surface2, paddingHorizontal: 14, borderRadius: 14, color: c.text }}
            />
            {step === 'genre' ? actionButton('Salvar gênero', { kind: 'genre', value: input }, !input.trim()) : (
              <>
                {actionButton('Adicionar tags', { kind: 'tags', value: input, include: true }, !parseTags(input).length)}
                {actionButton('Remover tags', { kind: 'tags', value: input, include: false }, !parseTags(input).length)}
              </>
            )}
          </>
        ) : null}
        {step === 'collection' ? (
          folders.length ? folders.map((folder) => (
            <Button key={folder.id} label={folder.name} variant={folder.id === folderId ? 'accent' : 'surface'}
              onPress={busy ? undefined : () => setFolderId(folder.id)} />
          )) : <Text variant="small" color="dim">Crie uma coleção na Estante para organizar os livros selecionados.</Text>
        ) : null}
        {step === 'favorite' ? (
          <>
            {actionButton('Adicionar aos favoritos', { kind: 'favorite', value: true })}
            {actionButton('Remover dos favoritos', { kind: 'favorite', value: false })}
          </>
        ) : null}
        {step === 'queue' ? (
          <>
            <Text variant="small" color="dim">A fila aceita livros que você ainda não começou.</Text>
            {actionButton('Adicionar à fila', { kind: 'queue', value: true })}
            {actionButton('Remover da fila', { kind: 'queue', value: false })}
          </>
        ) : null}
        {step === 'delete' ? (
          <>
            <Text variant="body">Os livros saem da estante e das coleções. Os arquivos deste aparelho também serão apagados. Você pode desfazer logo depois.</Text>
            <Button label="Apagar livros selecionados" variant="accent" onPress={busy ? undefined : () => onApply({ kind: 'delete' })} />
          </>
        ) : null}
      </ScrollView>
      {step === 'collection' && folderId && folders.some(({ id }) => id === folderId) ? (
        <View style={{ gap: 8 }}>
          {actionButton('Adicionar à coleção', { kind: 'collection', id: folderId, include: true })}
          {actionButton('Remover da coleção', { kind: 'collection', id: folderId, include: false })}
        </View>
      ) : null}
      <Button label={step === 'actions' ? 'Fechar' : 'Voltar às ações'} variant="ghost" onPress={busy ? undefined : closeOrBack} />
    </Sheet>
  );
}
