import { useEffect, useState } from 'react';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { ReaderFont } from '@/core/module';

const styles = {
  serif: 'Georgia, "Times New Roman", serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace',
  literata: '"Lume Literata", Georgia, serif',
  atkinson: '"Lume Atkinson", system-ui, sans-serif',
  palatino: 'Palatino, "Palatino Linotype", "Book Antiqua", serif',
  news: '"Iowan Old Style", "New York", Charter, Georgia, serif',
};

const bundled = {
  literata: { asset: require('../../../../assets/fonts/Literata.woff2') as number, name: 'Lume Literata', weight: '400 700' },
  atkinson: { asset: require('../../../../assets/fonts/AtkinsonHyperlegible.woff2') as number, name: 'Lume Atkinson', weight: '400' },
};

const cache = new Map<ReaderFont, Promise<string>>();

export function useReaderFont(font: ReaderFont) {
  const [loaded, setLoaded] = useState<{ font: ReaderFont; css: string }>();
  useEffect(() => {
    if (font !== 'literata' && font !== 'atkinson') return;
    let active = true;
    const { asset, name, weight } = bundled[font];
    let task = cache.get(font);
    if (!task) {
      task = Asset.fromModule(asset).downloadAsync().then(async ({ localUri }) => {
        if (!localUri) throw new Error('Fonte local indisponível.');
        const data = await new File(localUri).base64();
        return `@font-face{font-family:"${name}";src:url(data:font/woff2;base64,${data}) format("woff2");font-weight:${weight}}`;
      });
      cache.set(font, task);
    }
    void task.then((css) => {
      if (active) setLoaded({ font, css });
    }).catch(() => cache.delete(font));
    return () => { active = false; };
  }, [font]);
  return { family: styles[font] ?? styles.sans, css: loaded?.font === font ? loaded.css : undefined };
}
