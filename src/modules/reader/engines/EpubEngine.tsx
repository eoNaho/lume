import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView, type WebViewHandle, type WebViewMessageEvent } from '@/ui/WebView';
import type { ReaderEngineProps } from '@/core/module';
import { estimatePages, parseEpub, spineWeights, type EpubPackage } from '@/data/books/epub';
import { renderChapter } from '@/data/books/epubRender';
import { openZipFile } from '@/data/books/source';
import { resolveLink } from '@/data/books/links';
import { findSnippets, htmlToText } from '@/data/books/search';
import { readToc } from '@/data/books/toc';
import type { ZipFile } from '@/data/books/zip';
import { setPages } from '@/domain/actions';
import { EngineMessage, MISSING_FILE } from './EngineMessage';
import { useBookFile } from './useBookFile';

const FAMILY = {
  serif: 'Georgia, "Times New Roman", serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
} as const;

interface Loaded {
  zip: ZipFile;
  pkg: EpubPackage;
  weights: number[];
  cum: number[]; // peso acumulado antes de cada capítulo
  total: number; // soma dos pesos
  pages: number; // páginas estimadas
}

/** Rola até o elemento com esse `id` (ou `name`), se existir no capítulo. */
const scrollToAnchor = (id: string) =>
  `(function(){var i=${JSON.stringify(id)};var e=document.getElementById(i)||document.getElementsByName(i)[0];if(e)e.scrollIntoView();})();true;`;

/** Leitor de EPUB: cada capítulo vira uma página HTML na WebView; a posição global vem do peso (tamanho) dos capítulos. */
export function EpubEngine({ book, fontFamily, fontSize, theme, initialPage, onPage, onHighlight, highlights, onTools }: ReaderEngineProps) {
  const fileState = useBookFile(book);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chapter, setChapter] = useState<{ index: number; ratio: number } | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const web = useRef<WebViewHandle>(null);

  // estado "vivo" lido dentro de callbacks, sem recriar o WebView a cada rolagem
  const live = useRef({ ratio: 0, index: 0, highlights });
  live.current.highlights = highlights;
  const marked = useRef(new Set<string>());
  const tocRef = useRef<Awaited<ReturnType<typeof readToc>>>([]);
  const pendingMark = useRef<string | null>(null);
  const pendingAnchor = useRef<string | null>(null);

  // 1) abre o arquivo e lê o pacote
  useEffect(() => {
    if (fileState.state !== 'ready') return;
    let close: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const h = await openZipFile(fileState.file);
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
        live.current.ratio = ratio;
        live.current.index = index;
        setLoaded({ zip: h.zip, pkg, weights, cum, total, pages });
        setChapter({ index, ratio });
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
    marked.current = new Set(live.current.highlights);
    renderChapter(
      loaded.zip,
      loaded.pkg,
      chapter.index,
      { theme, fontFamily: FAMILY[fontFamily], fontSize },
      { ratio: chapter === null ? 0 : live.current.index === chapter.index ? live.current.ratio : chapter.ratio, highlights: live.current.highlights },
    )
      .then((h) => !cancelled && setHtml(h))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [loaded, chapter, theme, fontFamily, fontSize]);

  // sumário: pula para o início do capítulo escolhido
  const goTo = useCallback((index: number, mark?: string) => {
    if (index < 0) return;
    pendingMark.current = mark ?? null;
    live.current.index = index;
    live.current.ratio = 0;
    setHtml(null);
    setChapter({ index, ratio: 0 });
  }, []);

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
    onTools({ toc: tocRef.current, goTo, search });
    return () => onTools(null);
  }, [loaded, goTo, onTools]);

  // 3) novos grifos aparecem na hora, sem recarregar
  useEffect(() => {
    for (const q of highlights) {
      if (marked.current.has(q)) continue;
      marked.current.add(q);
      web.current?.injectJavaScript(`window.__mark&&window.__mark(${JSON.stringify(q)});true;`);
    }
  }, [highlights]);

  const report = useCallback(
    (index: number, ratio: number) => {
      if (!loaded) return;
      const f = (loaded.cum[index] + ratio * loaded.weights[index]) / loaded.total;
      onPage(Math.min(loaded.pages, Math.max(0, Math.round(f * loaded.pages))), loaded.pages);
    },
    [loaded, onPage],
  );

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      if (!loaded) return;
      let m: { t: string; r?: number; d?: number; q?: string; h?: string };
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      const index = live.current.index;
      if (m.t === 'scroll' || m.t === 'ready') {
        live.current.ratio = m.r ?? 0;
        report(index, live.current.ratio);
        if (m.t === 'ready' && pendingAnchor.current) {
          web.current?.injectJavaScript(scrollToAnchor(pendingAnchor.current));
          pendingAnchor.current = null;
        }
        if (m.t === 'ready' && pendingMark.current) {
          web.current?.injectJavaScript(`window.__mark&&window.__mark(${JSON.stringify(pendingMark.current)});true;`);
          pendingMark.current = null;
        }
      } else if (m.t === 'edge') {
        const next = index + (m.d ?? 0);
        if (next < 0 || next >= loaded.pkg.spine.length) return;
        live.current.index = next;
        live.current.ratio = m.d && m.d < 0 ? 1 : 0;
        setHtml(null);
        setChapter({ index: next, ratio: live.current.ratio });
      } else if (m.t === 'link' && m.h) {
        const target = resolveLink(m.h, loaded.pkg.spine[index].path, loaded.pkg.spine.map((s) => s.path));
        if (!target) return;
        if (target.kind === 'external') void Linking.openURL(target.url).catch(() => {});
        else if (target.kind === 'anchor') web.current?.injectJavaScript(scrollToAnchor(target.anchor));
        else {
          pendingAnchor.current = target.anchor ?? null;
          goTo(target.index);
        }
      } else if (m.t === 'highlight' && m.q) {
        marked.current.add(m.q);
        onHighlight?.(m.q, Math.round((loaded.cum[index] / loaded.total) * loaded.pages));
      }
    },
    [loaded, onHighlight, report, goTo],
  );

  const source = useMemo(() => (html ? { html, baseUrl: 'about:blank' } : null), [html]);

  if (fileState.state === 'missing') return <EngineMessage theme={theme} {...MISSING_FILE} />;
  if (error) return <EngineMessage theme={theme} title="Não consegui abrir este EPUB" body={error} />;
  if (!source) return <EngineMessage theme={theme} title="Abrindo…" busy />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <WebView
        key={`${chapter?.index}-${theme.id}-${fontFamily}-${fontSize}`}
        ref={web}
        source={source}
        originWhitelist={['*']}
        onMessage={onMessage}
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
