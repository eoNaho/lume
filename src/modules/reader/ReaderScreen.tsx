import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Icon } from '@/ui/Icon';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReaderTools } from '@/core/module';
import { registry } from '@/core/registry';
import { usePrefs } from '@/core/prefs';
import { useNav, type RouteMap } from '@/core/routes';
import { useDoc, useDocs } from '@/data/hooks';
import { COLL, addNote, logSession, setProgress } from '@/domain/actions';
import type { Book, Note } from '@/domain/types';
import { fonts, readerThemes } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { haptic } from '@/ui/haptics';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { SettingsSheet } from './SettingsSheet';

declare module '@/core/routes' {
  interface RouteMap {
    Reader: { bookId: string };
  }
}

export function ReaderScreen() {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { bookId } = useRoute<RouteProp<RouteMap, 'Reader'>>().params;
  const book = useDoc<Book>(COLL.books, bookId);
  const notes = useDocs<Note>(COLL.notes);
  const prefs = usePrefs((s) => s.prefs);
  const [sheet, setSheet] = useState(false);
  const [tools, setTools] = useState<ReaderTools | null>(null);
  const [tocOpen, setTocOpen] = useState(false);

  const theme = readerThemes[prefs.readerTheme] ?? readerThemes[3];
  const engine = book ? registry.formatFor(book.format) : undefined;
  const highlights = useMemo(
    () => notes.filter((n) => n.bookId === bookId && n.kind === 'highlight').map((n) => n.quote),
    [notes, bookId],
  );

  // Refs para o motor poder chamar callbacks estáveis sem reler o livro a cada página.
  const bookRef = useRef(book);
  bookRef.current = book;
  // Livros de arquivo reabrem onde pararam; o texto de exemplo tem só 4 páginas internas, então sempre começa do 1º.
  const startPage = book && book.format !== 'sample' ? book.read : 0;
  const lastPage = useRef(startPage);
  const session = useRef({ start: Date.now(), startRead: book?.read ?? 0 });

  const onPage = useCallback((page: number, _total: number) => {
    const b = bookRef.current;
    if (b && page > lastPage.current) void setProgress(b, b.read + (page - lastPage.current));
    lastPage.current = page;
  }, []);

  const onHighlight = useCallback(
    (quote: string, page: number) => {
      const b = bookRef.current;
      if (!b || highlights.includes(quote)) return;
      haptic.success();
      void addNote({ bookId: b.id, kind: 'highlight', quote, page: Math.max(page, b.read) });
    },
    [highlights],
  );

  // Ao sair, registra o tempo e as páginas lidas (ignora aberturas de menos de 20 s).
  useEffect(() => {
    const s = session.current;
    return () => {
      const secs = (Date.now() - s.start) / 1000;
      const b = bookRef.current;
      if (!b || secs < 20) return;
      void logSession(b.id, Math.max(1, Math.round(secs / 60)), Math.max(0, b.read - s.startRead));
    };
  }, []);

  if (!book) return null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 22,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <IconButton icon="back" label="Voltar" onPress={() => nav.goBack()} color={theme.fg} size={44} />
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text variant="label" color={theme.sub} numberOfLines={1}>{book.title}</Text>
          <Text variant="small" weight={700} color={theme.fg}>{book.author}</Text>
        </View>
        {tools ? (
          <PressableScale
            accessibilityLabel="Sumário"
            onPress={() => setTocOpen(true)}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.chip, marginRight: 8 }}
          >
            <Icon name="more" size={19} color={theme.fg} />
          </PressableScale>
        ) : null}
        <PressableScale
          accessibilityLabel="Ajustes de leitura"
          onPress={() => setSheet((v) => !v)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.chip }}
        >
          <Text style={{ fontFamily: fonts.read, fontSize: 19, color: theme.fg }}>Aa</Text>
        </PressableScale>
      </View>

      <View style={{ flex: 1 }}>
        {engine ? (
          <engine.Reader
            book={book}
            fontFamily={prefs.readerFont}
            fontSize={prefs.readerSize}
            theme={theme}
            initialPage={startPage}
            onPage={onPage}
            onHighlight={onHighlight}
            highlights={highlights}
            onTools={setTools}
          />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
            <Text variant="body" color={theme.sub} align="center">
              Nenhum leitor registrado para o formato "{book.format}".
            </Text>
          </View>
        )}
      </View>

      <View style={{ paddingHorizontal: 28, paddingBottom: insets.bottom + 18 }}>
        <View style={{ height: 3, borderRadius: 3, backgroundColor: theme.chip }}>
          <View style={{ height: 3, borderRadius: 3, width: `${book.pages > 0 ? Math.min(100, Math.round((book.read / book.pages) * 100)) : 0}%`, backgroundColor: theme.fg }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
          <Text variant="small" color={theme.sub}>{book.format === 'pdf' || book.format === 'cbz' ? 'toque nas laterais' : 'toque nas laterais · selecione para grifar'}</Text>
          <Text variant="small" color={theme.sub}>Pág. {book.read} de {book.pages}</Text>
        </View>
      </View>

      <SettingsSheet open={sheet} onClose={() => setSheet(false)} />

      <Sheet open={tocOpen} onClose={() => setTocOpen(false)} title="Sumário">
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 4 }}>
          {tools?.toc.map((t, i) => (
            <PressableScale
              key={`${t.target}-${i}`}
              accessibilityLabel={t.label}
              pressedScale={0.98}
              onPress={() => {
                setTocOpen(false);
                tools.goTo(t.target);
              }}
              style={{ minHeight: 44, justifyContent: 'center', paddingLeft: t.depth * 16, paddingVertical: 8 }}
            >
              <Text variant="body" weight={t.depth === 0 ? 700 : 500}>{t.label}</Text>
            </PressableScale>
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}
