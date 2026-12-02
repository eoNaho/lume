import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocale, useT } from '@/core/i18n';
import { useDocs } from '@/data/hooks';
import { COLL, createCollection, setBookInCollection } from '@/domain/actions';
import { collectionPath } from '@/domain/collections';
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
  const t = useT();
  const locale = useLocale();
  const { c, accent } = useTheme();
  const cols = useDocs<Collection>(COLL.collections);
  const paths = useMemo(() => {
    const byId = new Map(cols.map((col) => [col.id, col]));
    return cols.map((col) => ({
      col,
      path: collectionPath(byId, col.id).map((item) => item.name).join(' / '),
    })).sort((a, b) => a.path.localeCompare(b.path, locale));
  }, [cols, locale]);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const inCount = cols.filter((l) => l.bookIds.includes(book.id)).length;

  return (
    <View style={{ marginTop: 10 }}>
      <Button label={inCount ? t('collections.openWithCount', { n: inCount }) : t('collections.addToCollection')} onPress={() => setOpen(true)} />

      <Sheet open={open} onClose={() => setOpen(false)} title={t('collections.collections')}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
          {paths.map(({ col: l, path }) => {
            const on = l.bookIds.includes(book.id);
            return (
              <PressableScale
                key={l.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={path}
                onPress={() => void setBookInCollection(l, book.id, !on)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.surface2 }}
              >
                <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: l.color }} />
                <Text variant="body" weight={700} style={{ flex: 1 }}>{path}</Text>
                <Text variant="small" color="dim">{l.bookIds.length}</Text>
                <View style={{ width: 24, alignItems: 'center' }}>{on ? <Icon name="check" size={20} color={accent} /> : null}</View>
              </PressableScale>
            );
          })}
          {cols.length === 0 ? <Text variant="small" color="dim">{t('collections.noCollections')}</Text> : null}
        </ScrollView>
        <Button label={t('collections.newCollection')} icon="plus" variant="accent" onPress={() => setCreating(true)} />
      </Sheet>

      <PromptSheet
        open={creating}
        title={t('collections.newCollection')}
        placeholder={t('collections.namePlaceholder')}
        confirmLabel={t('collections.createAndAdd')}
        onClose={() => setCreating(false)}
        onSubmit={(name) => {
          void createCollection(name, [book.id]);
          setCreating(false);
        }}
      />
    </View>
  );
}
