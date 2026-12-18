import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView, type WebViewHandle, type WebViewMessageEvent } from '@/ui/WebView';
import { useT } from '@/core/i18n';
import { useNativeSelection } from './nativeSelection';
import type { ReaderEngineProps } from '@/core/module';
import { estimatePages, parseEpub, spineWeights, type EpubPackage } from '@/data/books/epub';
import { events } from '@/core/events';
import { openPassageScript, renderChapter, syncHighlightsScript } from '@/data/books/epubRender';
import { EpubReferences, type EpubLocation, type EpubPosition } from '@/data/books/epubNavigation';
import { openZipFile } from '@/data/books/source';
import { extractAnchorText } from '@/data/books/footnote';
import { resolveLink } from '@/data/books/links';
import { findSnippets, htmlToText } from '@/data/books/search';
import { readToc } from '@/data/books/toc';
import type { ZipFile } from '@/data/books/zip';
import { setPages } from '@/domain/actions';
import { EngineMessage, MissingFileMessage } from './EngineMessage';
import { useBookFile } from './useBookFile';

import { useReaderFont } from './readerFont';
import { logFailure } from '@/core/diagnostics';

interface Loaded {
  zip: ZipFile;
  pkg: EpubPackage;
  weights: number[];
  cum: number[]; // peso acumulado antes de cada capítulo
  total: number; // soma dos pesos
  pages: number; // páginas estimadas
}

const pageAt = (data: Loaded, index: number, ratio: number) =>
  Math.min(data.pages, Math.max(0, Math.round(((data.cum[index] + ratio * data.weights[index]) / data.total) * data.pages)));

/** Leitor de EPUB: cada capítulo vira uma página HTML na WebView; a posição global vem do peso (tamanho) dos capítulos. */
export function EpubEngine({ book, fontFamily, fontSize, lineSpacing, pageMargin, justify, hyphenate, theme, initialPage, onPage, onHighlight, onWord, onSelect, onChrome, onFootnote, highlights, highlightColors, onTools, onReferenceReturn, pageMode, pageAnimation, tapZones, columns, indent, paragraphGap, fontWeight }: ReaderEngineProps) {
  const t = useT();
  const fileState = useBookFile(book);
  const { family, css } = useReaderFont(fontFamily);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chapter, setChapter] = useState<EpubLocation | null>(null);
  const [document, setDocument] = useState<{ html: string; id: number } | null>(null);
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

  // estado "vivo" lido dentro de callbacks, sem recriar o WebView a cada rolagem
  const live = useRef({ place: { index: 0, position: { ratio: 0 } } as EpubLocation, highlights, ready: false, rebase: false, label: undefined as string | undefined });
  live.current.highlights = highlights;
  const colors = useRef(highlightColors);
  colors.current = highlightColors;
  const speechWaiter = useRef<((text: string) => void) | null>(null);
  const tocRef = useRef<Awaited<ReturnType<typeof readToc>>>([]);
  const pendingMark = useRef<{ text: string; offset?: number } | null>(null);
  const references = useRef(new EpubReferences());
  const documentId = useRef(0);

  const open = useCallback((place: EpubLocation, rebase = false) => {
    documentId.current++;
    live.current.place = place;
    live.current.ready = false;
    live.current.rebase = rebase;
    live.current.label = undefined;
    setDocument(null);
    setChapter(place);
  }, []);

  const back = useCallback(() => {
    const origin = references.current.back();
    if (!origin) return;
    open(origin, !references.current.active);
    if (!references.current.active) onReferenceReturn?.(null);
  }, [open, onReferenceReturn]);

  useEffect(() => () => onReferenceReturn?.(null), [onReferenceReturn]);

  // 1) abre o arquivo e lê o pacote
  useEffect(() => {
    if (fileState.state !== 'ready') return;
    let close: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const h = await openZipFile(fileState.file);
        if (cancelled) {
          h.close();
          return;
        }
        close = h.close;
        const pkg = await parseEpub(h.zip);
        const weights = spineWeights(h.zip, pkg);
        const total = weights.reduce((a, b) => a + b, 0);
        const cum: number[] = [];
        weights.reduce((acc, w, i) => ((cum[i] = acc), acc + w), 0);
        const pages = estimatePages(weights);
        const toc = await readToc(h.zip, pkg);
        if (cancelled) return;
        tocRef.current = toc;
        void setPages(book, pages);
        const f = Math.min(0.9999, Math.max(0, initialPage / pages));
        const target = f * total;
        let index = weights.findIndex((_, i) => cum[i] + weights[i] > target);
        if (index < 0) index = weights.length - 1;
        const ratio = Math.min(1, Math.max(0, (target - cum[index]) / weights[index]));
        setLoaded({ zip: h.zip, pkg, weights, cum, total, pages });
        open({ index, position: { ratio } });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
      close?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileState.state, book.id]);

  // 2) gera o HTML do capítulo (de novo se tema/fonte mudarem, mantendo a posição)
  useEffect(() => {
    if (!loaded || !chapter) return;
    let cancelled = false;
    const id = ++documentId.current;
    if (live.current.ready) live.current.rebase = true;
    live.current.ready = false;
    renderChapter(
      loaded.zip,
      loaded.pkg,
      chapter.index,
      { theme, fontFamily: family, fontSize, lineSpacing, pageMargin, justify, hyphenate, fontFace: css, pageMode, pageAnimation, tapZones, columns, indent, paragraphGap, fontWeight },
      { ...live.current.place.position, documentId: id, highlights: live.current.highlights, highlightColors: colors.current },
    )
      .then((html) => !cancelled && setDocument({ html, id }))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [loaded, chapter, theme, family, fontSize, lineSpacing, pageMargin, justify, hyphenate, css, pageMode, pageAnimation, tapZones, columns, indent, paragraphGap, fontWeight]);

  // sumário: pula para o início do capítulo escolhido
  const goTo = useCallback((index: number, mark?: string, offset?: number) => {
    if (!loaded || index < 0 || index >= loaded.pkg.spine.length) return;
    const fromReference = references.current.active;
    if (fromReference) {
      references.current.clear();
      onReferenceReturn?.(null);
    }
    pendingMark.current = mark ? { text: mark, offset } : null;
    open({ index, position: { ratio: 0 } }, fromReference || !!mark);
  }, [loaded, onReferenceReturn, open]);

  useEffect(() => {
    if (!loaded || !onTools) return;
    const search = async (q: string) => {
      const out: { target: number; snippet: string }[] = [];
      for (let i = 0; i < loaded.pkg.spine.length && out.length < 80; i++) {
        const text = htmlToText(await loaded.zip.readText(loaded.pkg.spine[i].path).catch(() => ''));
        for (const snippet of findSnippets(text, q, 3)) out.push({ target: i, snippet });
      }
      return out;
    };
    const readAloud = async () => {
      const index = live.current.place.index;
      const current = await new Promise<string>((resolve) => {
        const timer = setTimeout(() => {
          speechWaiter.current = null;
          resolve('');
        }, 4000);
        speechWaiter.current = (text) => {
          clearTimeout(timer);
          resolve(text);
        };
        web.current?.injectJavaScript('window.__speech&&window.__speech();true;');
      });
      if (!current) return '';
      const chapters = [current];
      for (const item of loaded.pkg.spine.slice(index + 1)) {
        const html = await loaded.zip.readText(item.path);
        chapters.push(htmlToText(html));
      }
      return chapters.join('\n\n');
    };
    onTools({
      toc: tocRef.current, goTo, search, readAloud,
      turn: (d) => web.current?.injectJavaScript(`window.__turn&&window.__turn(${d});true;`),
    });
    return () => onTools(null);
  }, [loaded, goTo, onTools]);

  // 3) novos grifos aparecem na hora, sem recarregar
  useEffect(() => {
    if (live.current.ready) web.current?.injectJavaScript(syncHighlightsScript(documentId.current, highlights, highlightColors));
  }, [highlights, highlightColors]);

  const selection = useNativeSelection({
    onSelect,
    onHighlight,
    page: () => (loaded ? pageAt(loaded, live.current.place.index, live.current.place.position.ratio) : 0),
    chapter: () => live.current.label,
  });
  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      if (!loaded) return;
      let m: { t: string; v: number; p?: EpubPosition; d?: number; q?: string; h?: string; heading?: string; c?: string; text?: string; rebase?: boolean };
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (m?.v !== documentId.current) return;
      const index = live.current.place.index;
      if (m.t === 'scroll' || m.t === 'ready') {
        if (m.t === 'ready') {
          live.current.ready = true;
          web.current?.injectJavaScript(syncHighlightsScript(documentId.current, live.current.highlights, colors.current));
          live.current.label = tocRef.current.find((item) => item.target === index)?.label || m.heading;
        }
        const position = m.p;
        if (!live.current.ready || !position || !Number.isFinite(position.ratio)) return;
        live.current.place = { index, position };
        references.current.report((rebase) => {
          const chapterPagesRemaining = (1 - Math.max(0, Math.min(1, position.ratio))) * loaded.weights[index] / loaded.total * loaded.pages;
          onPage(pageAt(loaded, index, position.ratio), loaded.pages, { rebase, chapter: live.current.label, chapterPagesRemaining });
        }, live.current.rebase || m.rebase === true);
        live.current.rebase = false;
        if (m.t === 'ready' && pendingMark.current) {
          const { text, offset } = pendingMark.current;
          web.current?.injectJavaScript(openPassageScript(text, offset));
          pendingMark.current = null;
        }
      } else if (m.t === 'edge') {
        if (m.d !== -1 && m.d !== 1) return;
        const next = index + m.d;
        if (next < 0 || next >= loaded.pkg.spine.length) return;
        open({ index: next, position: { ratio: m.d < 0 ? 1 : 0 } });
      } else if (m.t === 'chrome') onChrome?.();
      else if (m.t === 'link' && m.h) {
        const target = resolveLink(m.h, loaded.pkg.spine[index].path, loaded.pkg.spine.map((s) => s.path));
        if (!target) return;
        if (target.kind === 'external') void Linking.openURL(target.url).catch(() => {});
        else if (target.anchor && onFootnote) {
          const path = target.kind === 'anchor' ? loaded.pkg.spine[index].path : loaded.pkg.spine[target.index].path;
          void loaded.zip.readText(path).then((html) => {
            const text = extractAnchorText(html, target.anchor!);
            if (text) onFootnote({ label: typeof m.q === 'string' ? m.q : undefined, text });
            else {
              const origin = m.p ?? live.current.place.position;
              references.current.follow({ index, position: origin });
              onReferenceReturn?.(back);
              const next = target.kind === 'anchor' ? index : target.index;
              open({ index: next, position: { ratio: next === index ? origin.ratio : 0, anchor: target.anchor } });
            }
          }).catch(logFailure('link interno do EPUB'));
        } else {
          const origin = m.p ?? live.current.place.position;
          references.current.follow({ index, position: origin });
          onReferenceReturn?.(back);
          const next = target.kind === 'anchor' ? index : target.index;
          open({ index: next, position: { ratio: next === index ? origin.ratio : 0, anchor: target.anchor } });
        }
      } else if (m.t === 'speech') {
        speechWaiter.current?.(typeof m.text === 'string' ? m.text : '');
        speechWaiter.current = null;
      } else if (m.t === 'sel') {
        selection.onSel(m);
      } else if (m.t === 'word' && typeof m.q === 'string' && m.q) {
        onWord?.(m.q, typeof m.c === 'string' ? m.c : undefined);
      } else if (m.t === 'highlight' && m.q) {
        onHighlight?.(m.q, pageAt(loaded, index, live.current.place.position.ratio), live.current.label);
      }
    },
    [loaded, selection.onSel, onHighlight, onWord, onChrome, onFootnote, onPage, onReferenceReturn, back, open],
  );

  const source = useMemo(() => (document ? { html: document.html, baseUrl: 'about:blank' } : null), [document]);

  if (fileState.state === 'missing') return <MissingFileMessage theme={theme} book={book} />;
  if (error) return <EngineMessage theme={theme} title={t('reader.engine.epubError')} body={error} />;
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
