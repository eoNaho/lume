import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewHandle, type WebViewMessageEvent } from '@/ui/WebView';
import { useT } from '@/core/i18n';
import { useNativeSelection } from './nativeSelection';
import type { ReaderEngineProps } from '@/core/module';
import { events } from '@/core/events';
import { buildDocument, openPassageScript, syncHighlightsScript } from '@/data/books/epubRender';
import { decodeText, estimateTxtPages, textToHtml } from '@/data/books/txt';
import { setPages } from '@/domain/actions';
import { EngineMessage, MissingFileMessage } from './EngineMessage';
import { useBookFile } from './useBookFile';

import { useReaderFont } from './readerFont';

/**
 * Leitor de .txt. O texto vira parágrafos HTML e usa a mesma página do EPUB (rolagem, seleção de palavra,
 * grifo, voz alta), como se o livro tivesse um capítulo só. A página é estimada pelo tamanho do texto.
 */
export function TxtEngine({ book, fontFamily, fontSize, lineSpacing, pageMargin, justify, hyphenate, theme, initialPage, onPage, onHighlight, onWord, onSelect, onChrome, highlights, highlightColors, onTools, pageMode, pageAnimation, tapZones, columns, indent, paragraphGap, fontWeight }: ReaderEngineProps) {
  const t = useT();
  const fileState = useBookFile(book);
  const { family, css } = useReaderFont(fontFamily);
  const [text, setText] = useState<{ body: string; pages: number } | null>(null);
  const [document, setDocument] = useState<{ html: string; id: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const web = useRef<WebViewHandle>(null);

  // a voz acompanha o texto: o trecho que está sendo lido fica marcado e na tela
  useEffect(() => {
    const off = events.on('reader:speaking', ({ text: spoken }) => {
    if (!spoken) return;
    const sentence = spoken.match(/^.{20,160}?[.!?…](?=\s|$)/s)?.[0] ?? spoken.slice(0, 120);
    web.current?.injectJavaScript(openPassageScript(sentence.trim()));
    });
    return () => { off(); };
  }, []);
  const documentId = useRef(0);
  const pendingPassage = useRef<string | null>(null);
  const speechWaiter = useRef<((text: string) => void) | null>(null);
  const live = useRef({ ratio: 0, ready: false, rebase: false, pages: 1, highlights });
  live.current.highlights = highlights;
  const colors = useRef(highlightColors);
  colors.current = highlightColors;

  // 1) lê o arquivo
  useEffect(() => {
    if (fileState.state !== 'ready') return;
    let cancelled = false;
    (async () => {
      try {
        const raw = decodeText(new Uint8Array(await fileState.file.arrayBuffer()));
        const pages = estimateTxtPages(raw.length);
        if (cancelled) return;
        live.current.pages = pages;
        live.current.ratio = Math.min(0.9999, Math.max(0, initialPage / pages));
        void setPages(book, pages);
        setText({ body: textToHtml(raw), pages });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileState.state, book.id]);

  // 2) gera a página (de novo se tema ou fonte mudarem, mantendo onde a pessoa estava)
  useEffect(() => {
    if (!text) return;
    const id = ++documentId.current;
    if (live.current.ready) live.current.rebase = true;
    live.current.ready = false;
    setDocument({
      id,
      html: buildDocument(text.body, '', { theme, fontFamily: family, fontSize, lineSpacing, pageMargin, justify, hyphenate, fontFace: css, pageMode, pageAnimation, tapZones, columns, indent, paragraphGap, fontWeight }, { ratio: live.current.ratio, documentId: id, highlights: live.current.highlights, highlightColors: colors.current }),
    });
  }, [text, theme, family, fontSize, lineSpacing, pageMargin, justify, hyphenate, css, pageMode, pageAnimation, tapZones, columns, indent, paragraphGap, fontWeight]);

  const pageAt = (ratio: number) => Math.min(live.current.pages, Math.max(0, Math.round(ratio * live.current.pages)));

  // 3) ferramentas do leitor: sem sumário; ir para uma página e entregar texto à voz alta
  useEffect(() => {
    if (!text || !onTools) return;
    onTools({
      toc: [],
      goTo: (page, mark, offset) => {
        const ratio = Math.min(1, Math.max(0, page / text.pages));
        const script = mark ? openPassageScript(mark, offset, ratio)
          : `window.scrollTo(0,${ratio}*Math.max(0,document.documentElement.scrollHeight-window.innerHeight));true;`;
        if (live.current.ready) web.current?.injectJavaScript(script);
        else pendingPassage.current = script;
      },
      readAloud: () =>
        new Promise<string>((resolve) => {
          const timer = setTimeout(() => {
            speechWaiter.current = null;
            resolve('');
          }, 4000);
          speechWaiter.current = (t) => {
            clearTimeout(timer);
            resolve(t);
          };
          web.current?.injectJavaScript('window.__speech&&window.__speech();true;');
        }),
      turn: (d) => web.current?.injectJavaScript(`window.__turn&&window.__turn(${d});true;`),
    });
    return () => onTools(null);
  }, [text, onTools]);

  // novos grifos aparecem na hora, sem recarregar
  useEffect(() => {
    if (live.current.ready) web.current?.injectJavaScript(syncHighlightsScript(documentId.current, highlights, highlightColors));
  }, [highlights, highlightColors]);

  const selection = useNativeSelection({ onSelect, onHighlight, page: () => pageAt(live.current.ratio) });
  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: { t: string; v: number; p?: { ratio: number }; q?: string; c?: string; text?: string; rebase?: boolean };
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (m?.v !== documentId.current) return;
      if (m.t === 'scroll' || m.t === 'ready') {
        if (m.t === 'ready') {
          live.current.ready = true;
          web.current?.injectJavaScript(syncHighlightsScript(documentId.current, live.current.highlights, colors.current));
          if (pendingPassage.current) {
            web.current?.injectJavaScript(pendingPassage.current);
            pendingPassage.current = null;
          }
        }
        if (!live.current.ready || !m.p || !Number.isFinite(m.p.ratio)) return;
        live.current.ratio = m.p.ratio;
        onPage(pageAt(m.p.ratio), live.current.pages, { rebase: live.current.rebase || m.rebase === true });
        live.current.rebase = false;
      } else if (m.t === 'chrome') onChrome?.();
      else if (m.t === 'sel') {
        selection.onSel(m);
      } else if (m.t === 'highlight' && m.q) {
        onHighlight?.(m.q, pageAt(live.current.ratio));
      } else if (m.t === 'word' && m.q) onWord?.(m.q, m.c);
      else if (m.t === 'speech') {
        speechWaiter.current?.(m.text ?? '');
        speechWaiter.current = null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onPage, onHighlight, onWord, selection.onSel, onChrome],
  );

  const source = useMemo(() => (document ? { html: document.html, baseUrl: 'about:blank' } : null), [document]);

  if (fileState.state === 'missing') return <MissingFileMessage theme={theme} book={book} />;
  if (error) return <EngineMessage theme={theme} title={t('reader.engine.txtError')} body={error} />;
  if (!source) return <EngineMessage theme={theme} title={t('reader.opening')} busy />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <WebView
        key={document?.id}
        ref={web}
        source={source}
        originWhitelist={['*']}
        onMessage={onMessage}
        menuItems={selection.menuItems}
        onCustomMenuSelection={selection.onCustomMenuSelection}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith('about:blank#') || r.url.startsWith('data:')}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        style={{ flex: 1, backgroundColor: theme.bg }}
        containerStyle={{ backgroundColor: theme.bg }}
      />
    </View>
  );
}
