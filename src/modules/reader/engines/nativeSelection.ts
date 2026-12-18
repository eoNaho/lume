import { useCallback, useMemo, useRef } from 'react';
import { useT } from '@/core/i18n';
import type { ReaderEngineProps } from '@/core/module';

type Sel = { q: string; c?: string };

/**
 * Seleção de texto nativa do Android (alças, lupa e barra flutuante), com "Grifar" e "Mais" na própria barra.
 * A página manda a seleção atual (`sel`) para guardarmos o contexto; o texto final vem do item de menu tocado.
 */
export function useNativeSelection(opts: {
  onSelect?: ReaderEngineProps['onSelect'];
  onHighlight?: ReaderEngineProps['onHighlight'];
  page: () => number;
  chapter?: () => string | undefined;
}) {
  const t = useT();
  const last = useRef<Sel | null>(null);
  const { onSelect, onHighlight, page, chapter } = opts;
  const menuItems = useMemo(
    () => [
      { key: 'highlight', label: t('reader.selection.highlight') },
      { key: 'more', label: t('reader.selection.more') },
    ],
    [t],
  );
  const onSel = useCallback((m: { q?: unknown; c?: unknown }) => {
    last.current = typeof m.q === 'string' && m.q ? { q: m.q, c: typeof m.c === 'string' ? m.c : undefined } : null;
  }, []);
  const onCustomMenuSelection = useCallback(
    (e: { nativeEvent: { key: string; selectedText: string } }) => {
      const quote = (e.nativeEvent.selectedText || last.current?.q || '').replace(/\s+/g, ' ').trim();
      if (!quote) return;
      if (e.nativeEvent.key === 'highlight') onHighlight?.(quote, page(), chapter?.());
      else onSelect?.({ quote, context: last.current?.c, page: page(), chapter: chapter?.() });
    },
    [onHighlight, onSelect, page, chapter],
  );
  return { menuItems, onSel, onCustomMenuSelection };
}
