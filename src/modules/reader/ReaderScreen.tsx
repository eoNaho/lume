import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Slot } from '@/core/Slot';
import { events } from '@/core/events';
import { formatNumber, useLocale, useT } from '@/core/i18n';
import type { ReaderEngineProps, ReaderTools } from '@/core/module';
import { registry } from '@/core/registry';
import { usePrefs } from '@/core/prefs';
import { useNav, type RouteMap } from '@/core/routes';
import { useDoc, useDocs } from '@/data/hooks';
import { COLL, addBookmark, addNote, logSession, removeBookmark, setProgress } from '@/domain/actions';
import { lastHighlightFor } from '@/domain/readingReminder';
import type { Book, Bookmark, Note, ReadingPosition, ReadingReminder, ReadingSession } from '@/domain/types';
import { readerThemes } from '@/theme/tokens';
import { IconButton } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { edgePad } from '@/ui/layout';
import { Text } from '@/ui/Text';
import { formatClock, isPaused, newClock, ping, rebase, tick, type Clock } from './clock';
import { useReaderPrefs } from './useReaderPrefs';
import { NavigateSheet } from './NavigateSheet';
import { ReadingContext, ReminderEditor } from './ReadingContext';
import { SettingsSheet } from './SettingsSheet';
import { HighlightSheet } from './HighlightSheet';
import { SelectionSheet } from './SelectionSheet';
import { FootnoteSheet } from './FootnoteSheet';
import { useVolumeTurns } from './hardware';
import { readingPace } from './pace';
import { useBook } from '@/domain/books';

declare module '@/core/routes' {
  interface RouteMap {
    Reader: { bookId: string; passage?: { target: number; mark: string; offset?: number } };
  }
}

/** Escurecer é sempre preto por cima da página, em qualquer tema; por isso não vem da paleta. */
const DIM_COLOR = 'rgba(0,0,0,1)';

export function ReaderScreen() {
  const { bookId, passage } = useRoute<RouteProp<RouteMap, 'Reader'>>().params;
  return <ReaderSession key={bookId} bookId={bookId} passage={passage} />;
}

function ReaderSession({ bookId, passage }: RouteMap['Reader']) {
  const nav = useNav();
  const t = useT();
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const book = useBook(bookId);
  const notes = useDocs<Note>(COLL.notes);
  const reminder = useDoc<ReadingReminder>(COLL.readingReminders, bookId);
  const latestHighlight = useMemo(() => lastHighlightFor(notes, bookId), [notes, bookId]);
  const allMarks = useDocs<Bookmark>(COLL.bookmarks);
  const sessions = useDocs<ReadingSession>(COLL.sessions);
  const { prefs } = useReaderPrefs(bookId);
  const [sheet, setSheet] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [tools, setTools] = useState<ReaderTools | null>(null);
  const [showContext, setShowContext] = useState(() => !passage && (!!reminder || !!latestHighlight));
  const [editingReminder, setEditingReminder] = useState<ReadingPosition | null>(null);
  const [pendingHighlight, setPendingHighlight] = useState<Pick<Note, 'quote' | 'page' | 'chapter' | 'pdfRange'> | null>(null);
  const [pendingSelect, setPendingSelect] = useState<{ quote: string; context?: string; page: number; chapter?: string; pdfRange?: Note['pdfRange'] } | null>(null);
  const [footnote, setFootnote] = useState<{ label?: string; text: string } | null>(null);
  const [immersive, setImmersive] = useState(false);
  const [findQuery, setFindQuery] = useState<string | null>(null);
  const [referenceReturn, setReferenceReturn] = useState<(() => void) | null>(null);
  const openedPassage = useRef<typeof passage>(undefined);
  useEffect(() => {
    if (passage && tools && openedPassage.current !== passage) {
      openedPassage.current = passage;
      setShowContext(false);
      tools.goTo(passage.target, passage.mark, passage.offset);
    }
  }, [passage, tools]);
  const consulting = useRef(false);
  /** Salto para uma página marcada: o motor é remontado já abrindo ali. */
  const [jump, setJump] = useState<{ page: number; n: number } | null>(null);

  const theme = readerThemes[prefs.readerTheme] ?? readerThemes[3];
  const engine = book ? registry.formatFor(book.format) : undefined;
  const bookHighlights = useMemo(
    () => notes.filter((n) => n.bookId === bookId && n.kind === 'highlight'),
    [notes, bookId],
  );
  const highlights = useMemo(() => bookHighlights.map((note) => note.quote), [bookHighlights]);
  const highlightColors = useMemo(
    () => Object.fromEntries(bookHighlights.flatMap((note) =>
      note.color ? [[note.quote, note.color] as const] : [],
    )),
    [bookHighlights],
  );
  const pdfHighlights = useMemo(() => book?.format === 'pdf'
    ? bookHighlights.filter((note) => note.pdfRange).map(({ id, page, color, pdfRange }) => ({ id, page, color, pdfRange }))
    : undefined, [book?.format, bookHighlights]);
  const marks = useMemo(() => allMarks.filter((m) => m.bookId === bookId), [allMarks, bookId]);

  // Refs para o motor poder chamar callbacks estáveis sem reler o livro a cada página.
  const bookRef = useRef(book);
  bookRef.current = book;
  // reabre onde parou
  const startPage = book ? book.read : 0;
  const lastPage = useRef(startPage);
  const [current, setCurrent] = useState(startPage);
  const [chapterPagesRemaining, setChapterPagesRemaining] = useState<number>();
  const position = useRef<ReadingPosition>({ page: startPage });
  const session = useRef({ startRead: book?.read ?? 0 });

  // Relógio da sessão: só conta enquanto a pessoa lê (pausa sem atividade e em segundo plano).
  const clock = useRef<Clock>(newClock(Date.now()));
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      clock.current = tick(clock.current, now, AppState.currentState === 'active' && !consulting.current);
      setElapsed(clock.current.activeMs);
      setPaused(consulting.current || isPaused(clock.current, now));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Os timers do JS param em segundo plano. Fecha a conta ao sair e recomeça ao voltar, em vez de deixar o
  // primeiro tick depois da volta contar o tempo todo em que o app esteve fora como leitura.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const now = Date.now();
      clock.current = state === 'active' ? rebase(clock.current, now) : tick(clock.current, now, !consulting.current);
    });
    return () => sub.remove();
  }, []);

  const onReferenceReturn = useCallback((back: (() => void) | null) => {
    const next = !!back;
    if (consulting.current !== next) {
      const now = Date.now();
      clock.current = tick(clock.current, now, !consulting.current && AppState.currentState === 'active');
      consulting.current = next;
      if (!next) clock.current = ping(clock.current, now);
      setPaused(next);
    }
    setReferenceReturn(() => back);
  }, []);

  const onPage = useCallback<ReaderEngineProps['onPage']>((page, _total, options) => {
    clock.current = ping(clock.current, Date.now());
    const b = bookRef.current;
    if (b && !options?.rebase && page > lastPage.current) void setProgress(b, b.read + (page - lastPage.current));
    lastPage.current = page;
    position.current = { page, chapter: options?.chapter };
    setChapterPagesRemaining(options?.chapterPagesRemaining);
    setCurrent(page);
  }, []);

  const onHighlight = useCallback<NonNullable<ReaderEngineProps['onHighlight']>>(
    (quote, page, chapter, pdfRange) => {
      const b = bookRef.current;
      if (!b) return;
      const exists = pdfRange ? bookHighlights.some((note) => {
        const range = note.pdfRange;
        return note.page === page && range && range.startSpan === pdfRange.startSpan && range.startOffset === pdfRange.startOffset
          && range.endSpan === pdfRange.endSpan && range.endOffset === pdfRange.endOffset;
      }) : highlights.includes(quote);
      if (!exists) setPendingHighlight((pending) => pending ?? { quote, page, chapter, pdfRange });
    },
    [bookHighlights, highlights],
  );

  const onWord = useCallback((word: string, context?: string) => {
    const b = bookRef.current;
    if (b) events.emit('reader:word', { bookId: b.id, word, context });
  }, []);

  const onSelect = useCallback<NonNullable<ReaderEngineProps['onSelect']>>((sel) => {
    const quote = sel.quote.trim();
    if (!quote) return;
    setImmersive(false);
    setPendingSelect(sel);
  }, []);
  const onChrome = useCallback(() => setImmersive((v) => !v), []);
  const onFootnote = useCallback((note: { label?: string; text: string }) => {
    setImmersive(false);
    setFootnote(note);
  }, []);
  const onTurn = useCallback((dir: 1 | -1) => {
    tools?.turn?.(dir);
  }, [tools]);
  useVolumeTurns(prefs.readerVolumeKeys, onTurn);
  useKeepAwake('lume-reader');

  useEffect(() => {
    const lock =
      prefs.readerOrientation === 'landscape' ? ScreenOrientation.OrientationLock.LANDSCAPE
        : prefs.readerOrientation === 'portrait' ? ScreenOrientation.OrientationLock.PORTRAIT
          : ScreenOrientation.OrientationLock.DEFAULT;
    void ScreenOrientation.lockAsync(lock);
    return () => {
      void ScreenOrientation.unlockAsync();
    };
  }, [prefs.readerOrientation]);

  // Ao sair, registra o tempo ativo e as páginas lidas (ignora aberturas de menos de 20 s).
  useEffect(() => {
    const s = session.current;
    return () => {
      clock.current = tick(clock.current, Date.now(), AppState.currentState === 'active' && !consulting.current);
      const secs = clock.current.activeMs / 1000;
      const b = bookRef.current;
      if (!b || secs < 20) return;
      void logSession(b.id, Math.max(1, Math.round(secs / 60)), Math.max(0, b.read - s.startRead));
    };
  }, []);

  const pace = useMemo(() => readingPace(sessions, bookId), [sessions, bookId]);
  if (!book) return null;
  const speed = pace ?? readingPace([{ bookId, pages: book.read - session.current.startRead, minutes: elapsed / 60_000 }], bookId);
  const pagesRemaining = chapterPagesRemaining ?? Math.max(0, book.pages - current);
  const remainingMin = speed && pagesRemaining > 0 ? Math.max(1, Math.ceil(pagesRemaining / speed)) : undefined;

  const jumpToPage = (page: number) => {
    // a posição salva acompanha o salto (para trás também); senão as próximas viradas somariam a partir da posição antiga
    void setProgress(book, page);
    lastPage.current = page;
    position.current = { page };
    setCurrent(page);
    setJump((j) => ({ page, n: (j?.n ?? 0) + 1 }));
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {!immersive ? <View
        style={{
          paddingTop: insets.top + 8,
          paddingLeft: edgePad(insets.left),
          paddingRight: edgePad(insets.right),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} tone="ghost" color={theme.fg} size={44} />
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text variant="label" color={theme.sub} numberOfLines={1}>{book.title}</Text>
          <Text variant="small" weight={700} color={theme.fg}>{book.author}</Text>
        </View>
        <PressableScale
          accessibilityLabel={t('reader.a11y.navigate')}
          onPress={() => setNavOpen(true)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.chip, marginRight: 8 }}
        >
          <Icon name="bookmark" size={19} color={theme.fg} />
        </PressableScale>
        <PressableScale
          accessibilityLabel={t('reader.a11y.settings')}
          onPress={() => setSheet((v) => !v)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.chip }}
        >
          <Text style={{ fontWeight: '700', fontSize: 17, color: theme.fg }}>Aa</Text>
        </PressableScale>
      </View> : <View style={{ height: insets.top }} />}

      {referenceReturn ? (
        <PressableScale
          onPress={referenceReturn}
          style={{ alignSelf: 'center', minHeight: 44, marginVertical: 4, paddingHorizontal: 16, borderRadius: 22, backgroundColor: theme.chip, flexDirection: 'row', gap: 8, alignItems: 'center' }}
        >
          <Icon name="back" size={16} color={theme.fg} />
          <Text variant="small" weight={700} color={theme.fg}>{t('reader.reference.back')}</Text>
        </PressableScale>
      ) : null}

      <View style={{ flex: 1 }}>
        {engine ? (
          <engine.Reader
            key={jump?.n ?? 0}
            book={book}
            fontFamily={prefs.readerFont}
            fontSize={prefs.readerSize}
            lineSpacing={prefs.readerLineSpacing}
            pageMargin={prefs.readerMargin}
            justify={prefs.readerJustify}
            hyphenate={prefs.readerHyphenate}
            pageMode={prefs.readerPaged ? 'page' : 'scroll'}
            columns={prefs.readerColumns}
            indent={prefs.readerIndent}
            paragraphGap={prefs.readerParagraphGap}
            fontWeight={prefs.readerWeight}
            theme={theme}
            pdfZoom={prefs.readerPdfZoom}
            pdfScroll={prefs.readerPdfScroll}
            pdfCrop={prefs.readerPdfCrop}
            initialPage={jump ? jump.page : startPage}
            onPage={onPage}
            onHighlight={onHighlight}
            onWord={onWord}
            onSelect={onSelect}
            onChrome={onChrome}
            onFootnote={onFootnote}
            onReferenceReturn={onReferenceReturn}
            highlights={highlights}
            highlightColors={highlightColors}
            pdfHighlights={pdfHighlights}
            onTools={setTools}
          />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
            <Text variant="body" color={theme.sub} align="center">
              {t('reader.noEngine', { format: book.format })}
            </Text>
          </View>
        )}
        {prefs.readerDim > 0 ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: DIM_COLOR, opacity: prefs.readerDim }} />
        ) : null}
        {showContext && (reminder || latestHighlight) ? (
          <ReadingContext reminder={reminder} highlight={latestHighlight} theme={theme} onContinue={() => setShowContext(false)} />
        ) : null}
      </View>

      {!immersive ? <View style={{ paddingLeft: edgePad(insets.left), paddingRight: edgePad(insets.right), paddingBottom: insets.bottom + 18 }}>
        <View style={{ height: 3, borderRadius: 3, backgroundColor: theme.chip }}>
          <View style={{ height: 3, borderRadius: 3, width: `${book.pages > 0 ? Math.min(100, Math.round((book.read / book.pages) * 100)) : 0}%`, backgroundColor: theme.fg }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
          <Text
            variant="small"
            color={theme.sub}
            accessibilityLabel={t(paused ? 'reader.a11y.sessionTimePaused' : 'reader.a11y.sessionTime', { time: formatClock(elapsed) })}
          >
            {formatClock(elapsed)}{paused ? t('reader.paused') : ''}
          </Text>
          <Text variant="small" color={theme.sub}>{t('reader.pageOfTotal', { page: book.read, total: book.pages })}</Text>
        </View>
        {speed && !referenceReturn ? <Text variant="caption" color={theme.sub} style={{ marginTop: 4 }}>
          {t('reader.pace', { n: formatNumber(Math.round(speed * 10) / 10, locale) })}
          {remainingMin ? t(chapterPagesRemaining === undefined ? 'reader.paceRemaining.book' : 'reader.paceRemaining.chapter', { n: remainingMin }) : ''}
        </Text> : null}
        <PressableScale
          onPress={() => setEditingReminder(position.current)}
          style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
        >
          <Text variant="small" color={theme.fg}>{reminder ? t('reader.reminder.edit') : t('reader.reminder.add')}</Text>
        </PressableScale>
      </View> : <View style={{ height: insets.bottom }} />}

      <Slot name="reader.overlay" props={{ book, tools }} />
      <SettingsSheet open={sheet} bookId={book.id} format={book.format} onClose={() => setSheet(false)} />
      {pendingSelect && !pendingHighlight ? (
        <SelectionSheet
          quote={pendingSelect.quote}
          targetLang={prefs.dictionaryEdition}
          onClose={() => setPendingSelect(null)}
          onDefine={() => {
            events.emit('reader:word', { bookId, word: pendingSelect.quote, context: pendingSelect.context });
            setPendingSelect(null);
          }}
          onHighlight={() => {
            setPendingHighlight({
              quote: pendingSelect.quote,
              page: pendingSelect.page,
              chapter: pendingSelect.chapter,
              pdfRange: pendingSelect.pdfRange,
            });
            setPendingSelect(null);
          }}
          onFind={tools?.search ? () => {
            setFindQuery(pendingSelect.quote);
            setNavOpen(true);
            setPendingSelect(null);
          } : undefined}
          onSpeak={() => {
            events.emit('reader:speak', { text: pendingSelect.quote });
            setPendingSelect(null);
          }}
        />
      ) : null}
      {footnote ? <FootnoteSheet label={footnote.label} text={footnote.text} onClose={() => setFootnote(null)} /> : null}
      {pendingHighlight ? (
        <HighlightSheet
          quote={pendingHighlight.quote}
          initialColor={prefs.highlightColor ?? 'yellow'}
          onClose={() => setPendingHighlight(null)}
          onSave={async (color, text) => {
            await addNote({ ...pendingHighlight, bookId, kind: 'highlight', color, text: text || undefined });
            usePrefs.getState().set({ highlightColor: color });
            setPendingHighlight(null);
            haptic.success();
          }}
        />
      ) : null}
      {editingReminder ? (
        <ReminderEditor bookId={bookId} reminder={reminder} position={editingReminder} onClose={() => setEditingReminder(null)} />
      ) : null}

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
        initialQuery={findQuery}
        onInitialQueryConsumed={() => setFindQuery(null)}
      />
    </View>
  );
}
