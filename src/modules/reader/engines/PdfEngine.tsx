import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewHandle, type WebViewMessageEvent } from '@/ui/WebView';
import { useT } from '@/core/i18n';
import type { ReaderEngineProps } from '@/core/module';
import { PromptSheet } from '@/ui/PromptSheet';
import { base64Chunks } from '@/data/books/base64';
import { buildPdfDocument, isPdfHighlightRange } from '@/data/books/pdfHtml';
import { sendPdfRange } from '@/data/books/pdfRange';
import { MAX_PDF_FILE, MAX_PDF_INLINE } from '@/data/books/pdfLimits';
import { fileSource } from '@/data/books/source';
import { setPages } from '@/domain/actions';
import { EngineMessage, MissingFileMessage } from './EngineMessage';
import { useBookFile } from './useBookFile';

const MAX_INLINE = MAX_PDF_INLINE;
const MAX_FILE = MAX_PDF_FILE;

/** Senhas de PDF lembradas só nesta execução do app (nunca vão para disco nem para o backup). */
const savedPasswords = new Map<string, string>();

const isDark = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 90;
};

/** Leitor de PDF com pdf.js embutido (offline). Uma página do PDF = uma página do leitor; pinça para ampliar. */
export function PdfEngine({ book, theme, initialPage, onPage, onWord, onSelect, onHighlight, onChrome, onTools, pdfHighlights, pdfZoom = 1, pdfScroll, pdfCrop }: ReaderEngineProps) {
  const t = useT();
  const fileState = useBookFile(book);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  /** PDF protegido: o pdf.js pediu a senha e a folha está aberta. */
  const [passwordPrompt, setPasswordPrompt] = useState<{ wrong: boolean } | null>(null);
  const web = useRef<WebViewHandle>(null);
  /** Base64 do arquivo em pedaços (PDFs até MAX_INLINE). Mandados um a um para a WebView. */
  const bytes = useRef<string[] | null>(null);
  /** PDF grande: o pdf.js pede faixas e o app lê só o trecho pedido do disco. */
  const range = useRef<ReturnType<typeof fileSource> | null>(null);
  const rangeSize = useRef(0);
  const currentPage = useRef(Math.max(1, initialPage || 1));
  const sendHighlights = useCallback(() => {
    const items = (pdfHighlights ?? [])
      .filter((note) => Number.isSafeInteger(note.page) && note.page > 0 && isPdfHighlightRange(note.pdfRange))
      .map(({ page, color, pdfRange }) => ({ page, color, pdfRange }));
    web.current?.injectJavaScript(`window.__pdfHighlights?.(${JSON.stringify(items)});true;`);
  }, [pdfHighlights]);
  useEffect(sendHighlights, [sendHighlights]);
  useEffect(() => {
    web.current?.injectJavaScript(`window.__setZoom&&window.__setZoom(${pdfZoom});true;`);
  }, [pdfZoom]);
  useEffect(() => {
    web.current?.injectJavaScript(`window.__setCrop&&window.__setCrop(${pdfCrop ? 'true' : 'false'});true;`);
  }, [pdfCrop]);
  useEffect(() => {
    web.current?.injectJavaScript(`window.__setFlow&&window.__setFlow(${JSON.stringify(pdfScroll ? 'scroll' : 'page')});true;`);
  }, [pdfScroll]);
  // sumário e busca: o pdf.js mora dentro da WebView, então a busca é um pedido (com id) e uma resposta
  const toc = useRef<{ label: string; depth: number; target: number }[]>([]);
  const searches = useRef(new Map<number, (hits: { target: number; snippet: string; where: string }[]) => void>());
  const nextId = useRef(0);
  const speechWaiter = useRef<((text: string) => void) | null>(null);

  const publishTools = useCallback(() => {
    onTools?.({
      toc: toc.current,
      readAloud: () =>
        new Promise<string>((resolve) => {
          const timer = setTimeout(() => {
            speechWaiter.current = null;
            resolve('');
          }, 4000);
          speechWaiter.current = (text) => {
            clearTimeout(timer);
            resolve(text);
          };
          web.current?.injectJavaScript('window.__speech&&window.__speech();true;');
        }),
      goTo: (page, mark, offset) => web.current?.injectJavaScript(
        `window.__goto(${Math.max(1, Math.round(page))},${JSON.stringify(mark ?? null)},${JSON.stringify(offset ?? null)});true;`,
      ),
      search: (q: string) =>
        new Promise((resolve) => {
          const id = ++nextId.current;
          const timer = setTimeout(() => {
            searches.current.delete(id);
            resolve([]);
          }, 90_000);
          searches.current.set(id, (hits) => {
            clearTimeout(timer);
            resolve(hits);
          });
          web.current?.injectJavaScript(`window.__search(${id},${JSON.stringify(q)});true;`);
        }),
      turn: (d) => web.current?.injectJavaScript(`window.__turn&&window.__turn(${d});true;`),
    });
  }, [onTools]);

  useEffect(() => () => onTools?.(null), [onTools]);

  const html = useMemo(() => {
    // lazy: só carrega 1,4 MB de pdf.js quando alguém abre um PDF
    const { PDF_JS, PDF_WORKER_JS } = require('@/data/books/pdfjs.generated') as typeof import('@/data/books/pdfjs.generated');
    return buildPdfDocument(PDF_JS, PDF_WORKER_JS, { bg: theme.bg, fg: theme.fg, invert: theme.scheme === 'dark' || isDark(theme.bg) });
  }, [theme.bg, theme.scheme]);

  useEffect(() => {
    if (fileState.state !== 'ready') return;
    let cancelled = false;
    (async () => {
      try {
        if (fileState.file.size > MAX_FILE) throw new Error(t('reader.engine.pdfTooBig'));
        if (fileState.file.size <= MAX_INLINE) {
          // leitura assíncrona e base64 em pedaços, cedendo a vez: abrir um PDF médio não congela a tela
          const raw = new Uint8Array(await fileState.file.arrayBuffer());
          const parts = await base64Chunks(raw, { yieldFn: () => new Promise((r) => setTimeout(r, 0)), isCancelled: () => cancelled });
          if (!parts || cancelled) return;
          bytes.current = parts;
          range.current = null;
          rangeSize.current = 0;
        } else {
          bytes.current = null;
          range.current = fileSource(fileState.file);
          rangeSize.current = fileState.file.size;
        }
        if (!cancelled) setReady(true);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
      range.current?.close();
      range.current = null;
    };
  }, [fileState.state, book.id]);

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: { t: string; n?: number; p?: number; m?: string; id?: number; b?: number; e?: number; items?: { label: string; depth: number; p: number }[]; hits?: { p: number; s: string }[]; q?: string; c?: string; text?: string; r?: unknown; rebase?: boolean; wrong?: boolean };
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (m.t === 'ready' && (bytes.current || range.current)) {
        sendHighlights();
        const setup = `window.__setZoom&&window.__setZoom(${pdfZoom});window.__setCrop&&window.__setCrop(${pdfCrop ? 'true' : 'false'});window.__setFlow&&window.__setFlow(${JSON.stringify(pdfScroll ? 'scroll' : 'page')});`;
        const password = JSON.stringify(savedPasswords.get(book.id) ?? '');
        if (range.current) {
          web.current?.injectJavaScript(`${setup}window.__loadRange(${rangeSize.current},${currentPage.current},${password});true;`);
        } else {
          // vários envios pequenos em vez de uma string de dezenas de MB atravessando a ponte de uma vez
          const parts = bytes.current ?? [];
          void (async () => {
            web.current?.injectJavaScript('window.__parts=[];true;');
            for (const part of parts) {
              web.current?.injectJavaScript(`window.__parts.push(${JSON.stringify(part)});true;`);
              await new Promise((r) => setTimeout(r, 0));
            }
            web.current?.injectJavaScript(`${setup}window.__load(window.__parts.join(''),${currentPage.current},${password});window.__parts=null;true;`);
          })();
        }
      } else if (m.t === 'password') setPasswordPrompt({ wrong: m.wrong === true });
      else if (m.t === 'range' && typeof m.b === 'number' && typeof m.e === 'number' && range.current) {
        // o pdf.js pediu [b, e): lê do disco em partes pequenas e entrega pela ponte
        const src = range.current.src;
        void sendPdfRange(src, m.b, m.e, (js) => web.current?.injectJavaScript(js), () => web.current !== null)
          .catch((e) => setError(e instanceof Error ? e.message : String(e)));
      } else if (m.t === 'pages' && m.n) {
        void setPages(book, m.n);
        publishTools();
      } else if (m.t === 'toc' && m.items) {
        toc.current = m.items.map((i) => ({ label: i.label, depth: i.depth, target: i.p }));
        publishTools();
      } else if (m.t === 'search' && m.id !== undefined) {
        const done = searches.current.get(m.id);
        searches.current.delete(m.id);
        done?.((m.hits ?? []).map((h) => ({ target: h.p, snippet: h.s, where: t('reader.place.page', { n: h.p }) })));
      } else if (m.t === 'speech') {
        speechWaiter.current?.(m.text ?? '');
        speechWaiter.current = null;
      } else if (m.t === 'chrome') onChrome?.();
      else if (m.t === 'select' && typeof m.q === 'string' && m.q) {
        const pdfRange = isPdfHighlightRange(m.r) ? m.r : undefined;
        onSelect?.({ quote: m.q, context: m.c, page: m.p ?? currentPage.current, pdfRange });
      } else if (m.t === 'word' && m.q) onWord?.(m.q, m.c);
      else if (m.t === 'highlight' && typeof m.q === 'string' && m.q.length >= 8 && m.q.length <= 600
        && m.p === currentPage.current && isPdfHighlightRange(m.r)) {
        onHighlight?.(m.q, m.p, undefined, m.r);
      } else if (m.t === 'page' && m.p) {
        currentPage.current = m.p;
        onPage(m.p, book.pages, { rebase: m.rebase === true });
      }
      else if (m.t === 'error') setError(m.m ?? t('reader.engine.pdfReadError'));
    },
    [book, onHighlight, onPage, onWord, onSelect, onChrome, pdfZoom, pdfCrop, pdfScroll, publishTools, sendHighlights, t],
  );
  const source = useMemo(() => ({ html, baseUrl: 'about:blank' }), [html]);

  const submitPassword = (value: string) => {
    savedPasswords.set(book.id, value);
    setPasswordPrompt(null);
    web.current?.injectJavaScript(`window.__pdfPassword(${JSON.stringify(value)});true;`);
  };
  const cancelPassword = () => {
    setPasswordPrompt(null);
    web.current?.injectJavaScript('window.__pdfPassword(null);true;');
    setError(t('reader.engine.pdfPasswordCancelled'));
  };

  if (fileState.state === 'missing') return <MissingFileMessage theme={theme} book={book} />;
  if (error) return <EngineMessage theme={theme} title={t('reader.engine.pdfError')} body={error} />;
  if (!ready) return <EngineMessage theme={theme} title={t('reader.opening')} busy />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <WebView
        ref={web}
        source={source}
        originWhitelist={['*']}
        onMessage={onMessage}
        javaScriptEnabled
        scalesPageToFit
        setSupportMultipleWindows={false}
        overScrollMode="never"
        style={{ flex: 1, backgroundColor: theme.bg }}
        containerStyle={{ backgroundColor: theme.bg }}
      />
      <PromptSheet
        open={!!passwordPrompt}
        title={t(passwordPrompt?.wrong ? 'reader.engine.pdfPasswordWrong' : 'reader.engine.pdfPasswordTitle')}
        message={t('reader.engine.pdfPasswordBody')}
        placeholder={t('reader.engine.pdfPasswordPlaceholder')}
        confirmLabel={t('common.open')}
        secureTextEntry
        maxLength={128}
        onSubmit={submitPassword}
        onClose={cancelPassword}
      />
    </View>
  );
}
