import { useState } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useNav, type RouteMap } from '@/core/routes';
import { Slot } from '@/core/Slot';
import { docStore } from '@/data/docStore';
import { useDoc } from '@/data/hooks';
import { COLL, deleteBook, restoreBook, setFinished, setRating, updateBookInfo } from '@/domain/actions';
import { parseTags } from '@/domain/tags';
import { parseSeriesVolume } from '@/domain/series';
import { statusOf, type Book } from '@/domain/types';
import { removeLocalFile } from '@/data/server/files';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { haptic } from '@/ui/haptics';
import { toast } from '@/ui/Toast';

declare module '@/core/routes' {
  interface RouteMap {
    BookOptions: { bookId: string };
  }
}

export function BookOptionsScreen() {
  const nav = useNav();
  const { bookId } = useRoute<RouteProp<RouteMap, 'BookOptions'>>().params;
  const book = useDoc<Book>(COLL.books, bookId);
  return (
    <Screen>
      <View style={{ gap: 10 }}>
        <IconButton icon="arrowLeft" label="Voltar à estante" onPress={() => nav.goBack()} />
        {book ? (
          <>
            <Text variant="title">{book.title}</Text>
            <Slot name="book-options.sections" props={{ book }} />
            <BookManage key={book.id} book={book} />
          </>
        ) : (
          <Text variant="body" color="dim">Este livro saiu da estante.</Text>
        )}
      </View>
    </Screen>
  );
}

/** Encaixado em `detail.actions`: nota, marcar como lido, editar e apagar. */
export function BookManage({ book }: { book: Book }) {
  const { c, accent } = useTheme();
  const nav = useNav();
  const [editing, setEditing] = useState(false);
  const finished = statusOf(book) === 'finished';
  const rounded = Math.round(book.rating);

  const confirmDelete = () =>
    Alert.alert(`Apagar "${book.title}"?`, 'O livro sai da estante e das coleções. As notas, o lembrete e o arquivo deste aparelho também são removidos. Dá para desfazer logo depois.', [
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
              if (undone || docStore.get<Book>(COLL.books, book.id)) return;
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
                void restoreBook(deleted).catch(() => toast.show('Não foi possível restaurar o livro.'));
              },
            });
          }).catch(() => toast.show('Não foi possível apagar o livro.'));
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

  const volume = parseSeriesVolume(seriesIndex);
  const invalidVolume = !!series.trim() && !!seriesIndex.trim() && volume === undefined;
  const field = (label: string, value: string, set: (v: string) => void, keyboard: 'number-pad' | 'decimal-pad' | 'default' = 'default') => (
    <TextInput
      value={value}
      onChangeText={set}
      placeholder={label}
      placeholderTextColor={faint}
      accessibilityLabel={label}
      keyboardType={keyboard}
      style={{ height: 48, borderRadius: 24, paddingHorizontal: 18, backgroundColor: bg, color: text, fontWeight: '500', fontSize: 15 }}
    />
  );

  return (
    <Sheet open={open} onClose={onClose} title="Editar livro">
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 330 }} contentContainerStyle={{ gap: 12 }}>
      {field('Título', title, setTitle)}
      {field('Autor', author, setAuthor)}
      {field('Gênero', genre, setGenre)}
      {field('Páginas', pages, setPages, 'number-pad')}
      {field('Série (opcional)', series, setSeries)}
      {field('Número na série', seriesIndex, setSeriesIndex, 'decimal-pad')}
      {invalidVolume ? <Text variant="small" accessibilityLiveRegion="polite">Informe um número maior que zero ou deixe em branco.</Text> : null}
      {field('Tags separadas por vírgula', tags, setTags)}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label="Salvar"
          variant="accent"
          onPress={invalidVolume ? undefined : () => {
            void updateBookInfo(book, {
              title,
              author,
              genre,
              pages: Number(pages.replace(/\D/g, '')),
              series,
              seriesIndex: volume ?? 0,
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
