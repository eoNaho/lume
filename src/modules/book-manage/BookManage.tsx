import { useState } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';
import { useNav } from '@/core/routes';
import { deleteBook, restoreBook, setFinished, setRating, updateBookInfo } from '@/domain/actions';
import { parseTags } from '@/domain/tags';
import { statusOf, type Book } from '@/domain/types';
import { removeLocalFile } from '@/data/server/files';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { toast } from '@/ui/Toast';

/** Encaixado em `detail.actions`: nota, marcar como lido, editar e apagar. */
export function BookManage({ book }: { book: Book }) {
  const { c, accent } = useTheme();
  const nav = useNav();
  const [editing, setEditing] = useState(false);
  const finished = statusOf(book) === 'finished';
  const rounded = Math.round(book.rating);

  const confirmDelete = () =>
    Alert.alert(`Apagar "${book.title}"?`, 'Some da estante, das coleções e das notas. Dá para desfazer logo depois.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          haptic.success();
          nav.goBack();
          void deleteBook(book).then((deleted) => {
            // o arquivo só some depois do aviso: desfazer precisa dele
            let undone = false;
            setTimeout(() => {
              if (undone) return;
              try {
                removeLocalFile(book);
              } catch {
                /* arquivo já não existe */
              }
            }, 5500);
            toast.show(`"${book.title}" apagado`, {
              label: 'Desfazer',
              onPress: () => {
                undone = true;
                haptic.success();
                void restoreBook(deleted);
              },
            });
          });
        },
      },
    ]);

  return (
    <View style={{ gap: 12, marginTop: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="body" weight={700}>Sua nota</Text>
        <View style={{ flexDirection: 'row' }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <PressableScale
              key={n}
              pressedScale={0.85}
              accessibilityLabel={`Dar ${n} ${n === 1 ? 'estrela' : 'estrelas'}`}
              accessibilityState={{ selected: n === rounded }}
              onPress={() => {
                haptic.tap();
                void setRating(book, n === rounded ? 0 : n);
              }}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text variant="title" size={26} color={n <= rounded ? 'accent' : 'faint'}>★</Text>
            </PressableScale>
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button
          label={finished ? 'Marcar como não lido' : 'Marcar como lido'}
          icon="check"
          size="sm"
          onPress={() => {
            haptic.success();
            void setFinished(book, !finished);
          }}
        />
        <Button label="Editar dados" size="sm" onPress={() => setEditing(true)} />
        <Button label="Apagar livro" variant="ghost" size="sm" onPress={confirmDelete} />
      </View>

      <EditSheet book={book} open={editing} onClose={() => setEditing(false)} accent={accent} bg={c.surface2} text={c.text} faint={c.faint} />
    </View>
  );
}

function EditSheet({ book, open, onClose, bg, text, faint }: { book: Book; open: boolean; onClose: () => void; accent: string; bg: string; text: string; faint: string }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [genre, setGenre] = useState(book.genre);
  const [pages, setPages] = useState(String(book.pages));
  const [series, setSeries] = useState(book.series ?? '');
  const [seriesIndex, setSeriesIndex] = useState(book.seriesIndex ? String(book.seriesIndex) : '');
  const [tags, setTags] = useState((book.tags ?? []).join(', '));

  const field = (label: string, value: string, set: (v: string) => void, numeric = false) => (
    <TextInput
      value={value}
      onChangeText={set}
      placeholder={label}
      placeholderTextColor={faint}
      accessibilityLabel={label}
      keyboardType={numeric ? 'number-pad' : 'default'}
      style={{ height: 48, borderRadius: 24, paddingHorizontal: 18, backgroundColor: bg, color: text, fontFamily: fonts.sans500, fontSize: 15 }}
    />
  );

  return (
    <Sheet open={open} onClose={onClose} title="Editar livro">
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 330 }} contentContainerStyle={{ gap: 12 }}>
      {field('Título', title, setTitle)}
      {field('Autor', author, setAuthor)}
      {field('Gênero', genre, setGenre)}
      {field('Páginas', pages, setPages, true)}
      {field('Série (opcional)', series, setSeries)}
      {field('Número na série', seriesIndex, setSeriesIndex, true)}
      {field('Tags separadas por vírgula', tags, setTags)}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label="Salvar"
          variant="accent"
          onPress={() => {
            void updateBookInfo(book, {
              title,
              author,
              genre,
              pages: Number(pages.replace(/\D/g, '')),
              series,
              seriesIndex: Number(seriesIndex.replace(/\D/g, '')),
              tags: parseTags(tags),
            });
            onClose();
          }}
        />
        <Button label="Cancelar" variant="ghost" onPress={onClose} />
      </View>
    </Sheet>
  );
}
