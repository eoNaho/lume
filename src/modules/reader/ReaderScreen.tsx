import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReaderTools } from '@/core/module';
import { registry } from '@/core/registry';
import { usePrefs } from '@/core/prefs';
import { useNav, type RouteMap } from '@/core/routes';
import { useDoc, useDocs } from '@/data/hooks';
import { COLL, addBookmark, addNote, logSession, removeBookmark, setProgress } from '@/domain/actions';
import type { Book, Bookmark, Note } from '@/domain/types';
import { readerThemes } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { formatClock, isPaused, newClock, ping, rebase, tick, type Clock } from './clock';
import { NavigateSheet } from './NavigateSheet';
import { SettingsSheet } from './SettingsSheet';

declare module '@/core/routes' {
  interface RouteMap {
    Reader: { bookId: string };
  }
}

/** Escurecer é sempre preto por cima da página, em qualquer tema; por isso não vem da paleta. */
const DIM_COLOR = 'rgba(0,0,0,1)';

export function ReaderScreen() {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { bookId } = useRoute<RouteProp<RouteMap, 'Reader'>>().params;
  const book = useDoc<Book>(COLL.books, bookId);
  const notes = useDocs<Note>(COLL.notes);
  const allMarks = useDocs<Bookmark>(COLL.bookmarks);
  const prefs = usePrefs((s) => s.prefs);
  const [sheet, setSheet] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [tools, setTools] = useState<ReaderTools | null>(null);
  /** Salto para uma página marcada: o motor é remontado já abrindo ali. */
  const [jump, setJump] = useState<{ page: number; n: number } | null>(null);

  const theme = readerThemes[prefs.readerTheme] ?? readerThemes[3];
  const engine = book ? registry.formatFor(book.format) : undefined;
  const highlights = useMemo(
    () => notes.filter((n) => n.bookId === bookId && n.kind === 'highlight').map((n) => n.quote),
    [notes, bookId],
  );
  const marks = useMemo(() => allMarks.filter((m) => m.bookId === bookId), [allMarks, bookId]);

  // Refs para o motor poder chamar callbacks estáveis sem reler o livro a cada página.
  const bookRef = useRef(book);
  bookRef.current = book;
  // Livros de arquivo reabrem onde pararam; o texto de exemplo tem só 4 páginas internas, então sempre começa do 1º.
  const startPage = book && book.format !== 'sample' ? book.read : 0;
  const lastPage = useRef(startPage);
  const [current, setCurrent] = useState(startPage);
  const session = useRef({ startRead: book?.read ?? 0 });

  // Relógio da sessão: só conta enquanto a pessoa lê (pausa sem atividade e em segundo plano).
  const clock = useRef<Clock>(newClock(Date.now()));
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      clock.current = tick(clock.current, now, AppState.currentState === 'active');
      setElapsed(clock.current.activeMs);
      setPaused(isPaused(clock.current, now));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Os timers do JS param em segundo plano. Fecha a conta ao sair e recomeça ao voltar, em vez de deixar o
  // primeiro tick depois da volta contar o tempo todo em que o app esteve fora como leitura.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const now = Date.now();
      clock.current = state === 'active' ? rebase(clock.current, now) : tick(clock.current, now, true);
    });
    return () => sub.remove();
  }, []);

  const onPage = useCallback((page: number, _total: number) => {
    clock.current = ping(clock.current, Date.now());
    const b = bookRef.current;
    if (b && page > lastPage.current) void setProgress(b, b.read + (page - lastPage.current));
    lastPage.current = page;
    setCurrent(page);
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

  // Ao sair, registra o tempo ativo e as páginas lidas (ignora aberturas de menos de 20 s).
  useEffect(() => {
    const s = session.current;
    return () => {
      clock.current = tick(clock.current, Date.now(), AppState.currentState === 'active');
      const secs = clock.current.activeMs / 1000;
      const b = bookRef.current;
      if (!b || secs < 20) return;
      void logSession(b.id, Math.max(1, Math.round(secs / 60)), Math.max(0, b.read - s.startRead));
    };
  }, []);

  if (!book) return null;

  const jumpToPage = (page: number) => {
    // a posição salva acompanha o salto (para trás também); senão as próximas viradas somariam a partir da posição antiga
    void setProgress(book, page);
    lastPage.current = page;
    setCurrent(page);
    setJump((j) => ({ page, n: (j?.n ?? 0) + 1 }));
  };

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
        <PressableScale
          accessibilityLabel="Navegar: sumário, busca e marcadores"
          onPress={() => setNavOpen(true)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.chip, marginRight: 8 }}
        >
          <Icon name="bookmark" size={19} color={theme.fg} />
        </PressableScale>
        <PressableScale
          accessibilityLabel="Ajustes de leitura"
          onPress={() => setSheet((v) => !v)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.chip }}
        >
          <Text style={{ fontWeight: '700', fontSize: 17, color: theme.fg }}>Aa</Text>
        </PressableScale>
      </View>

      <View style={{ flex: 1 }}>
        {engine ? (
          <engine.Reader
            key={jump?.n ?? 0}
            book={book}
            fontFamily={prefs.readerFont}
            fontSize={prefs.readerSize}
            theme={theme}
            initialPage={jump ? jump.page : startPage}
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
        {prefs.readerDim > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: DIM_COLOR, opacity: prefs.readerDim }} />
        ) : null}
      </View>

      <View style={{ paddingHorizontal: 28, paddingBottom: insets.bottom + 18 }}>
        <View style={{ height: 3, borderRadius: 3, backgroundColor: theme.chip }}>
          <View style={{ height: 3, borderRadius: 3, width: `${book.pages > 0 ? Math.min(100, Math.round((book.read / book.pages) * 100)) : 0}%`, backgroundColor: theme.fg }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
          <Text variant="small" color={theme.sub} accessibilityLabel={`Tempo de leitura nesta sessão ${formatClock(elapsed)}${paused ? ', pausado' : ''}`}>
            {formatClock(elapsed)}{paused ? ' · pausado' : ''}
          </Text>
          <Text variant="small" color={theme.sub}>Pág. {book.read} de {book.pages}</Text>
        </View>
      </View>

      <SettingsSheet open={sheet} onClose={() => setSheet(false)} />

      <NavigateSheet
        open={navOpen}
        onClose={() => setNavOpen(false)}
        tools={tools}
        bookmarks={marks}
        currentPage={current}
        totalPages={book.pages}
        onAddBookmark={() => {
          haptic.success();
          void addBookmark(book.id, current);
        }}
        onRemoveBookmark={(id) => void removeBookmark(id)}
        onJumpPage={jumpToPage}
      />
    </View>
  );
}
