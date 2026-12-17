import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, useWindowDimensions, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { useT, type MessageKey } from '@/core/i18n';
import type { ReaderEngineProps } from '@/core/module';
import { cbzPages, comicPages } from '@/data/books/cbz';
import { groupOf, singleGroups, spreadGroups } from '@/data/books/comicSpreads';
import { rarImagePages } from '@/data/books/rar';
import { openRarFile, openTarFile, openZipFile } from '@/data/books/source';
import { docStore } from '@/data/docStore';
import { setComicMode, setComicRtl, setComicView, setPages } from '@/domain/actions';
import { convertComicOnDevice, convertCbrOnServer, isUnreadableCbr } from '@/data/server/files';
import { comicNativeAvailable } from '@/data/books/comicArchive';
import { useServer } from '@/data/server/session';
import { Button } from '@/ui/Button';
import { effectiveComicMode, looksLikeWebtoon } from '@/data/books/webtoon';
import { PressableScale } from '@/ui/Pressable';
import { ZoomView } from '@/ui/ZoomView';
import { Text } from '@/ui/Text';
import { EngineMessage, MissingFileMessage } from './EngineMessage';
import { useBookFile } from './useBookFile';
import { WebtoonView, type WebtoonHandle } from './WebtoonView';

/** Padrão antigo do aparelho (antes a direção valia para todos os quadrinhos). Hoje só vale para livro sem marcação. */
const RTL_KEY = 'reader.cbz.rtl';

/** Leitor de quadrinhos e mangá (CBZ). Lê as imagens do zip sob demanda, com as duas seguintes já preparadas. */
export function CbzEngine({ book, theme, initialPage, onPage, onChrome, onTools }: ReaderEngineProps) {
  const t = useT();
  const fileState = useBookFile(book);
  const [names, setNames] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [uri, setUri] = useState<string | null>(null);
  const [nextUri, setNextUri] = useState<string | null>(null);
  const { width, height } = useWindowDimensions();
  const view = book.comic?.view ?? 'auto';
  const spread = view === 'double' ? width >= 360 : view === 'single' ? false : width > height && width >= 600;
  const [deviceRtl, setDeviceRtl] = useState(false);
  // mangá é por livro: do ComicInfo.xml ou do botão; sem marcação, vale o padrão antigo do aparelho
  const rtl = book.comic?.rtl ?? deviceRtl;
  /** Páginas que se mostraram largas ao abrir (já são duplas): ficam sozinhas no modo de página dupla. */
  const [wide, setWide] = useState<ReadonlySet<number>>(() => new Set());
  /** As primeiras páginas são tiras compridas: o quadrinho é webtoon (vale enquanto a pessoa não escolhe). */
  const [detectedWebtoon, setDetectedWebtoon] = useState(false);
  const mode = effectiveComicMode(book.comic?.mode, detectedWebtoon);
  const webtoon = useRef<WebtoonHandle>(null);
  const loggedIn = useServer((s) => !!s.token);
  const [converting, setConverting] = useState(false);
  /** Reabre o arquivo (depois de converter o CBR, o livro aponta para o CBZ novo). */
  const [attempt, setAttempt] = useState(0);
  const zip = useRef<{ read: (name: string) => Promise<Uint8Array> } | null>(null);
  const cache = useRef(new Map<number, Promise<string>>());
  const dir = useRef<Directory | null>(null);
  const triedNative = useRef(false);

  useEffect(() => {
    void docStore.getMeta(RTL_KEY).then((v) => setDeviceRtl(v === '1'));
  }, []);

  useEffect(() => {
    if (fileState.state !== 'ready') return;
    let close: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        try {
          const h = await openZipFile(fileState.file);
          close = h.close;
          zip.current = h.zip;
          const list = cbzPages(h.zip);
          if (list.length === 0) throw new Error(t('reader.engine.noImages'));
          if (cancelled) return;
          void setPages(book, list.length);
          setNames(list);
          setIndex(Math.min(list.length - 1, Math.max(0, (initialPage || 1) - 1)));
        } catch (zipErr) {
          // CBR (RAR) ou CBT (TAR): o mesmo leitor, outra forma de abrir o pacote
          const h = await openRarFile(fileState.file)
            .then((r) => ({ close: r.close, archive: r.rar, names: rarImagePages(r.rar) }))
            .catch(async (rarErr) => {
              try {
                const tar = await openTarFile(fileState.file);
                return { close: tar.close, archive: tar.tar, names: comicPages(tar.tar.entries.keys()) };
              } catch {
                throw rarErr;
              }
            });
          close = h.close;
          zip.current = h.archive;
          const list = h.names;
          if (list.length === 0) throw zipErr instanceof Error ? zipErr : new Error(t('reader.engine.noImages'));
          if (cancelled) return;
          void setPages(book, list.length);
          setNames(list);
          setIndex(Math.min(list.length - 1, Math.max(0, (initialPage || 1) - 1)));
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (cancelled) return;
        if (comicNativeAvailable() && !triedNative.current) {
          triedNative.current = true;
          setConverting(true);
          try {
            if (await convertComicOnDevice(book)) {
              if (!cancelled) {
                setError(null);
                setNames(null);
                setAttempt((a) => a + 1);
              }
              return;
            }
          } catch {
            /* cai no cartão de conversão / servidor */
          } finally {
            if (!cancelled) setConverting(false);
          }
        }
        setError(/inválido|diretório/i.test(msg) ? t('reader.engine.cbzInvalid') : msg);
      }
    })();
    return () => {
      cancelled = true;
      close?.();
      zip.current = null;
      cache.current.clear();
      try {
        if (dir.current?.exists) dir.current.delete();
      } catch {
        /* cache já removido */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileState.state, book.id, attempt]);

  const load = useCallback(
    (i: number): Promise<string> => {
      const hit = cache.current.get(i);
      if (hit) return hit;
      const p = (async () => {
        if (!zip.current || !names) throw new Error('fechado');
        if (!dir.current) {
          dir.current = new Directory(Paths.cache, `cbz-${book.id}`);
          if (!dir.current.exists) dir.current.create({ intermediates: true });
        }
        const name = names[i];
        const out = new File(dir.current, `${i}.${name.split('.').pop()}`);
        if (!out.exists) {
          out.create();
          await out.write(await zip.current.read(name));
        }
        return out.uri;
      })();
      cache.current.set(i, p);
      p.catch(() => cache.current.delete(i));
      return p;
    },
    [names, book.id],
  );

  useEffect(() => {
    if (!names || book.comic?.mode) return;
    let alive = true;
    const size = (u: string) => new Promise<{ width: number; height: number }>((res) => Image.getSize(u, (w, h) => res({ width: w, height: h }), () => res({ width: 0, height: 0 })));
    void Promise.all(names.slice(0, 3).map((_, i) => load(i).then(size).catch(() => ({ width: 0, height: 0 }))))
      .then((sizes) => alive && setDetectedWebtoon(looksLikeWebtoon(sizes)));
    return () => {
      alive = false;
    };
  }, [names, load, book.comic?.mode]);

  const doublePages = book.comic?.doublePages;
  const groups = useMemo(() => {
    if (!names) return [];
    if (!spread) return singleGroups(names.length);
    return spreadGroups(names.length, new Set([...(doublePages ?? []), ...wide]));
  }, [names, spread, doublePages, wide]);
  const group = groups[groupOf(groups, index)] ?? [index];
  const [first, second] = group;

  /** Imagem mais larga que alta já é uma página dupla. */
  const measure = (i: number, u: string) =>
    Image.getSize(u, (w, h) => {
      if (w > h * 1.05) setWide((s) => (s.has(i) ? s : new Set([...s, i])));
    }, () => {});

  useEffect(() => {
    if (!names || mode === 'webtoon') return;
    let alive = true;
    setUri(null);
    setNextUri(null);
    load(first)
      .then((u) => {
        if (!alive) return;
        setUri(u);
        measure(first, u);
        if (second !== undefined) {
          void load(second).then((next) => {
            if (!alive) return;
            setNextUri(next);
            measure(second, next);
          }).catch(() => {});
        }
        // o progresso conta a última página que está na tela
        onPage((second ?? first) + 1, names.length);
        const after = (second ?? first) + 1;
        for (const j of [after, after + 1]) if (j < names.length) void load(j).then((x) => Image.prefetch(x)).catch(() => {});
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first, second, names, load, mode]);

  const go = (d: number) => {
    if (!names) return;
    const g = Math.max(0, Math.min(groups.length - 1, groupOf(groups, index) + d));
    const next = groups[g]?.[0] ?? index;
    if (next !== index) setIndex(next);
  };

  useEffect(() => {
    onTools?.({
      toc: [],
      goTo: (page) => {
        if (!names) return;
        if (mode === 'webtoon') webtoon.current?.goTo(page);
        else setIndex(Math.min(names.length - 1, Math.max(0, page - 1)));
      },
      // na rolagem, "virar a página" (volume) rola uma tela; webtoon é sempre de cima para baixo
      turn: (d) => (mode === 'webtoon' ? webtoon.current?.scrollBy(d) : go(rtl ? -d : d)),
      pageImage: (page) => load(page - 1),
    });
    return () => onTools?.(null);
  }, [names, rtl, onTools, index, groups, load, mode]);

  /** Toque simples (sem zoom): borda esquerda volta, o resto avança; o modo mangá inverte os lados. Centro esconde a moldura. */
  const onTap = (x: number) => {
    if (x > 0.32 && x < 0.68) {
      onChrome?.();
      return;
    }
    go(x < 0.4 !== rtl ? -1 : 1);
  };

  if (fileState.state === 'missing') return <MissingFileMessage theme={theme} book={book} />;
  if (error && isUnreadableCbr(error)) {
    const native = comicNativeAvailable();
    return (
      <View style={{ flex: 1 }}>
        <EngineMessage
          theme={theme}
          title={t('reader.comic.cbrTitle')}
          body={t(native ? 'reader.comic.cbrNative' : loggedIn ? 'reader.comic.cbrConvert' : 'reader.comic.cbrLogin')}
        />
        {native || loggedIn ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 48, alignItems: 'center' }}>
            <Button
              label={t(converting ? 'reader.comic.converting' : native ? 'reader.comic.convertDevice' : 'reader.comic.convert')}
              variant="accent"
              onPress={async () => {
                if (converting) return;
                setConverting(true);
                try {
                  if (native) {
                    const ok = await convertComicOnDevice(book);
                    if (!ok) await convertCbrOnServer(book);
                  } else {
                    await convertCbrOnServer(book);
                  }
                  setError(null);
                  setNames(null);
                  setAttempt((a) => a + 1);
                } catch (e) {
                  setError(e instanceof Error && !isUnreadableCbr(e.message) ? e.message : t('reader.comic.convertFailed'));
                } finally {
                  setConverting(false);
                }
              }}
            />
          </View>
        ) : null}
      </View>
    );
  }
  if (error) return <EngineMessage theme={theme} title={t('reader.engine.cbzError')} body={error} />;
  if (!names) return <EngineMessage theme={theme} title={t('reader.opening')} busy />;

  const modeButton = (
    <PressableScale
      accessibilityLabel={t(mode === 'webtoon' ? 'reader.comic.a11y.webtoon' : 'reader.comic.a11y.paged')}
      onPress={() => void setComicMode(book.id, mode === 'webtoon' ? 'pages' : 'webtoon')}
      style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' }}
    >
      <View style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: theme.chip, justifyContent: 'center' }}>
        <Text variant="caption" color={theme.fg}>{t(mode === 'webtoon' ? 'reader.comic.webtoon' : 'reader.comic.paged')}</Text>
      </View>
    </PressableScale>
  );

  if (mode === 'webtoon') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <WebtoonView
          ref={webtoon}
          count={names.length}
          initialPage={initialPage || 1}
          load={load}
          onPage={(page) => onPage(page, names.length)}
          onTap={() => onChrome?.()}
          pageLabel={(page) => t('reader.comic.pageOfTotal', { page, total: names.length })}
          theme={theme}
        />
        <View style={{ position: 'absolute', top: 0, right: 8 }}>{modeButton}</View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ZoomView key={first} onTap={onTap}>
        {uri ? (
          <View style={{ flex: 1, flexDirection: rtl ? 'row-reverse' : 'row' }}>
            <Image source={{ uri }} resizeMode="contain" style={{ flex: 1 }} accessibilityLabel={t('reader.comic.pageOfTotal', { page: first + 1, total: names.length })} />
            {second !== undefined ? <View style={{ flex: 1 }}>
              {nextUri ? <Image source={{ uri: nextUri }} resizeMode="contain" style={{ flex: 1 }} accessibilityLabel={t('reader.comic.pageOfTotal', { page: second + 1, total: names.length })} /> : <ActivityIndicator color={theme.sub} />}
            </View> : null}
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={theme.sub} />
          </View>
        )}
      </ZoomView>
      {/* só deste livro: alternar aqui não muda os outros quadrinhos */}
      <View style={{ position: 'absolute', top: 0, right: 8, flexDirection: 'row' }}>
      {modeButton}
      <PressableScale
        accessibilityLabel={t('reader.comic.a11y.view', { view: t(`reader.comic.view.${view}` as MessageKey) })}
        onPress={() => void setComicView(book.id, view === 'auto' ? 'double' : view === 'double' ? 'single' : 'auto')}
        style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' }}
      >
        <View style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: theme.chip, justifyContent: 'center' }}>
          <Text variant="caption" color={theme.fg}>{t(`reader.comic.view.${view}` as MessageKey)}</Text>
        </View>
      </PressableScale>
      <PressableScale
        accessibilityLabel={t(rtl ? 'reader.comic.a11y.manga' : 'reader.comic.a11y.comic')}
        onPress={() => void setComicRtl(book.id, !rtl)}
        style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' }}
      >
        <View style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: theme.chip, justifyContent: 'center' }}>
          <Text variant="caption" color={theme.fg}>{t(rtl ? 'reader.comic.manga' : 'reader.comic.comic')}</Text>
        </View>
      </PressableScale>
      </View>
    </View>
  );
}
