import { useState } from 'react';
import { View } from 'react-native';
import { useDocs } from '@/data/hooks';
import { COLL, createCollection, setBookInCollection } from '@/domain/actions';
import type { Book, Collection } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { PromptSheet } from '@/ui/PromptSheet';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

/** Encaixado em `detail.actions`: escolhe em quais coleções o livro está, ou cria uma nova. */
export function AddToCollection({ book }: { book: Book }) {
  const { c, accent } = useTheme();
  const cols = useDocs<Collection>(COLL.collections);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const inCount = cols.filter((l) => l.bookIds.includes(book.id)).length;

  return (
    <View style={{ marginTop: 10 }}>
      <Button label={inCount ? `Coleções · ${inCount}` : 'Adicionar a uma coleção'} onPress={() => setOpen(true)} />

      <Sheet open={open} onClose={() => setOpen(false)} title="Coleções">
        <View style={{ gap: 8 }}>
          {cols.map((l) => {
            const on = l.bookIds.includes(book.id);
            return (
              <PressableScale
                key={l.id}
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${l.name}${on ? ', livro está nesta coleção' : ''}`}
                onPress={() => void setBookInCollection(l, book.id, !on)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.surface2 }}
              >
                <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: l.color }} />
                <Text variant="body" weight={700} style={{ flex: 1 }}>{l.name}</Text>
                <Text variant="small" color="dim">{l.bookIds.length}</Text>
                <View style={{ width: 24, alignItems: 'center' }}>{on ? <Icon name="check" size={20} color={accent} /> : null}</View>
              </PressableScale>
            );
          })}
          {cols.length === 0 ? <Text variant="small" color="dim">Você ainda não tem coleções.</Text> : null}
          <Button label="Nova coleção" icon="plus" variant="accent" onPress={() => setCreating(true)} />
        </View>
      </Sheet>

      <PromptSheet
        open={creating}
        title="Nova coleção"
        placeholder="Nome da coleção"
        confirmLabel="Criar e adicionar"
        onClose={() => setCreating(false)}
        onSubmit={(name) => {
          void createCollection(name, [book.id]);
          setCreating(false);
        }}
      />
    </View>
  );
}
