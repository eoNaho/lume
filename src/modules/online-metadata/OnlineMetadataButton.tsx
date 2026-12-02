import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { coverUrl, parseSearch, searchUrl } from '@/data/books/openLibrary';
import { thumbnail } from '@/data/books/metadata';
import { fillBookMeta } from '@/domain/actions';
import type { Book } from '@/domain/types';
import { Button } from '@/ui/Button';
import { toast } from '@/ui/Toast';

const TIMEOUT_MS = 12_000;

async function getWithTimeout(url: string): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Encaixado em `detail.actions`, só com a opção ligada nos Ajustes: completa páginas, gênero e capa que faltam. */
export function OnlineMetadataButton({ book }: { book: Book }) {
  const t = useT();
  const enabled = usePrefs((s) => s.prefs.onlineMetadata);
  const [busy, setBusy] = useState(false);
  if (!enabled) return null;

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await getWithTimeout(searchUrl(book.title, book.author));
      if (!res.ok) throw new Error(t('metadata.badStatus', { status: res.status }));
      const meta = parseSearch(await res.json(), book.title);
      if (!meta) {
        toast.show(t('metadata.notFound'));
        return;
      }
      let thumb: string | undefined;
      if (meta.coverId && !book.thumb) {
        try {
          const img = await getWithTimeout(coverUrl(meta.coverId));
          if (img.ok) thumb = await thumbnail(new Uint8Array(await img.arrayBuffer()), 'capa.jpg');
        } catch {
          /* sem capa: o resto dos dados ainda vale */
        }
      }
      const filled = await fillBookMeta(book, { pages: meta.pages, genre: meta.genre, thumb });
      toast.show(filled.length ? t('metadata.filled', { fields: filled.join(', ') }) : t('metadata.alreadyComplete'));
    } catch (e) {
      Alert.alert(t('metadata.searchFailed'), e instanceof Error ? e.message : t('metadata.checkConnection'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ marginTop: 10 }}>
      <Button label={busy ? t('metadata.searching') : t('metadata.search')} onPress={() => void run()} />
    </View>
  );
}
