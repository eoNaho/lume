import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, useWindowDimensions, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { useT } from '@/core/i18n';
import type { ReaderEngineProps } from '@/core/module';
import { cbzPages } from '@/data/books/cbz';
import { rarImagePages } from '@/data/books/rar';
import { openRarFile, openZipFile } from '@/data/books/source';
import { docStore } from '@/data/docStore';
import { setPages } from '@/domain/actions';
import { PressableScale } from '@/ui/Pressable';
import { ZoomView } from '@/ui/ZoomView';
import { Text } from '@/ui/Text';
import { EngineMessage, MissingFileMessage } from './EngineMessage';
import { useBookFile } from './useBookFile';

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
  const spread = width > height && width >= 600;
  const [rtl, setRtl] = useState(false);
  const zip = useRef<{ read: (name: string) => Promise<Uint8Array> } | null>(null);
  const cache = useRef(new Map<number, Promise<string>>());
  const dir = useRef<Directory | null>(null);

  useEffect(() => {
    void docStore.getMeta(RTL_KEY).then((v) => setRtl(v === '1'));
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
          const h = await openRarFile(fileState.file);
          close = h.close;
          zip.current = h.rar;
          const list = rarImagePages(h.rar);
          if (list.length === 0) throw zipErr instanceof Error ? zipErr : new Error(t('reader.engine.noImages'));
          if (cancelled) return;
          void setPages(book, list.length);
          setNames(list);
          setIndex(Math.min(list.length - 1, Math.max(0, (initialPage || 1) - 1)));
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!cancelled) setError(/inválido|diretório/i.test(msg) ? t('reader.engine.cbzInvalid') : msg);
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
  }, [fileState.state, book.id]);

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
    if (!names) return;
    let alive = true;
    setUri(null);
    setNextUri(null);
    load(index)
      .then((u) => {
        if (!alive) return;
        setUri(u);
        if (spread && index + 1 < names.length) void load(index + 1).then((next) => { if (alive) setNextUri(next); }).catch(() => {});
        onPage(index + 1, names.length);
        for (const j of [index + 1, index + 2]) if (j < names.length) void load(j).then((x) => Image.prefetch(x)).catch(() => {});
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, names, load, spread]);

  const go = (d: number) => {
    if (!names) return;
    const next = Math.max(0, Math.min(names.length - 1, index + d * (spread ? 2 : 1)));
    if (next !== index) setIndex(next);
  };

  useEffect(() => {
    onTools?.({
      toc: [],
      goTo: (page) => {
        if (!names) return;
        setIndex(Math.min(names.length - 1, Math.max(0, page - 1)));
      },
      turn: (d) => go(rtl ? -d : d),
    });
    return () => onTools?.(null);
  }, [names, rtl, onTools, index, spread]);

  /** Toque simples (sem zoom): borda esquerda volta, o resto avança; o modo mangá inverte os lados. Centro esconde a moldura. */
  const onTap = (x: number) => {
    if (x > 0.32 && x < 0.68) {
      onChrome?.();
      return;
    }
    go(x < 0.4 !== rtl ? -1 : 1);
  };

  if (fileState.state === 'missing') return <MissingFileMessage theme={theme} bookId={book.id} />;
  if (error) return <EngineMessage theme={theme} title={t('reader.engine.cbzError')} body={error} />;
  if (!names) return <EngineMessage theme={theme} title={t('reader.opening')} busy />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ZoomView key={index} onTap={onTap}>
        {uri ? (
          <View style={{ flex: 1, flexDirection: rtl ? 'row-reverse' : 'row' }}>
            <Image source={{ uri }} resizeMode="contain" style={{ flex: 1 }} accessibilityLabel={t('reader.comic.pageOfTotal', { page: index + 1, total: names.length })} />
            {spread && index + 1 < names.length ? <View style={{ flex: 1 }}>
              {nextUri ? <Image source={{ uri: nextUri }} resizeMode="contain" style={{ flex: 1 }} accessibilityLabel={t('reader.comic.pageOfTotal', { page: index + 2, total: names.length })} /> : <ActivityIndicator color={theme.sub} />}
            </View> : null}
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={theme.sub} />
          </View>
        )}
      </ZoomView>
      <PressableScale
        accessibilityLabel={t(rtl ? 'reader.comic.a11y.manga' : 'reader.comic.a11y.comic')}
        onPress={() => {
          setRtl((v) => {
            void docStore.setMeta(RTL_KEY, v ? '0' : '1');
            return !v;
          });
        }}
        style={{ position: 'absolute', top: 6, right: 12, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: theme.chip, justifyContent: 'center' }}
      >
        <Text variant="caption" color={theme.fg}>{t(rtl ? 'reader.comic.manga' : 'reader.comic.comic')}</Text>
      </PressableScale>
    </View>
  );
}
