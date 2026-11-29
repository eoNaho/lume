import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import type { ReaderEngineProps } from '@/core/module';
import { cbzPages } from '@/data/books/cbz';
import { openZipFile } from '@/data/books/source';
import type { ZipFile } from '@/data/books/zip';
import { docStore } from '@/data/docStore';
import { setPages } from '@/domain/actions';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { EngineMessage, MISSING_FILE } from './EngineMessage';
import { useBookFile } from './useBookFile';

const RTL_KEY = 'reader.cbz.rtl';

/** Leitor de quadrinhos e mangá (CBZ). Lê as imagens do zip sob demanda, com as duas seguintes já preparadas. */
export function CbzEngine({ book, theme, initialPage, onPage }: ReaderEngineProps) {
  const fileState = useBookFile(book);
  const [names, setNames] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [uri, setUri] = useState<string | null>(null);
  const [rtl, setRtl] = useState(false);
  const zip = useRef<ZipFile | null>(null);
  const cache = useRef(new Map<number, Promise<string>>());
  const dir = useRef<Directory | null>(null);
  const width = useRef(1);
  const touch = useRef({ t: 0, x: 0, y: 0 });

  useEffect(() => {
    void docStore.getMeta(RTL_KEY).then((v) => setRtl(v === '1'));
  }, []);

  useEffect(() => {
    if (fileState.state !== 'ready') return;
    let close: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const h = await openZipFile(fileState.file);
        close = h.close;
        zip.current = h.zip;
        const list = cbzPages(h.zip);
        if (list.length === 0) throw new Error('Nenhuma imagem encontrada neste arquivo.');
        if (cancelled) return;
        void setPages(book, list.length);
        setNames(list);
        setIndex(Math.min(list.length - 1, Math.max(0, (initialPage || 1) - 1)));
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!cancelled) setError(/inválido|diretório/i.test(msg) ? 'Este arquivo não é um ZIP. CBR (RAR) ainda não é suportado: converta para CBZ.' : msg);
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
          out.write(await zip.current.read(name));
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
    load(index)
      .then((u) => {
        if (!alive) return;
        setUri(u);
        onPage(index + 1, names.length);
        for (const j of [index + 1, index + 2]) if (j < names.length) void load(j).then((x) => Image.prefetch(x)).catch(() => {});
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, names, load]);

  const go = (d: number) => {
    if (!names) return;
    const next = index + d;
    if (next >= 0 && next < names.length) setIndex(next);
  };

  const onStart = (e: GestureResponderEvent) => {
    touch.current = { t: Date.now(), x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
  };
  const onEnd = (e: GestureResponderEvent) => {
    const { t, x, y } = touch.current;
    if (Date.now() - t > 280 || Math.abs(e.nativeEvent.pageX - x) > 10 || Math.abs(e.nativeEvent.pageY - y) > 10) return;
    const left = e.nativeEvent.pageX / width.current < 0.4;
    go(left !== rtl ? -1 : 1); // modo mangá inverte os lados
  };

  if (fileState.state === 'missing') return <EngineMessage theme={theme} {...MISSING_FILE} />;
  if (error) return <EngineMessage theme={theme} title="Não consegui abrir este arquivo" body={error} />;
  if (!names) return <EngineMessage theme={theme} title="Abrindo…" busy />;

  return (
    <View
      style={{ flex: 1, backgroundColor: theme.bg }}
      onLayout={(e: LayoutChangeEvent) => (width.current = e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={onStart}
      onResponderRelease={onEnd}
    >
      {uri ? (
        <Image source={{ uri }} resizeMode="contain" style={{ flex: 1 }} accessibilityLabel={`Página ${index + 1} de ${names.length}`} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.sub} />
        </View>
      )}
      <PressableScale
        accessibilityLabel={rtl ? 'Modo mangá: direita para esquerda. Tocar para trocar' : 'Modo quadrinho: esquerda para direita. Tocar para trocar'}
        onPress={() => {
          setRtl((v) => {
            void docStore.setMeta(RTL_KEY, v ? '0' : '1');
            return !v;
          });
        }}
        style={{ position: 'absolute', top: 6, right: 12, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: theme.chip, justifyContent: 'center' }}
      >
        <Text variant="caption" color={theme.fg}>{rtl ? 'Mangá ← ' : 'Quadrinho →'}</Text>
      </PressableScale>
    </View>
  );
}
