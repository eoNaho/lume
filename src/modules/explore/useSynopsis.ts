import { useEffect, useRef, useState } from 'react';
import { useLocale, useT } from '@/core/i18n';
import { fetchWorkSynopsis } from '@/data/discover/api';
import type { RecommendedBook } from '@/data/discover/types';

export function useSynopsis(book: RecommendedBook | null) {
  const t = useT();
  const locale = useLocale();
  const [synopsis, setSynopsis] = useState<string | null>(null);
  const [loadingSynopsis, setLoadingSynopsis] = useState(false);
  const [translatedSynopsis, setTranslatedSynopsis] = useState<string | null>(null);
  const [showingTranslated, setShowingTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    generation.current++;
    setSynopsis(book?.description ?? null);
    setTranslatedSynopsis(null);
    setShowingTranslated(false);
    setTranslating(false);
    setTranslateError(null);
    if (!book?.workKey) { setLoadingSynopsis(false); return; }
    let active = true;
    const controller = new AbortController();
    setLoadingSynopsis(true);
    void fetchWorkSynopsis(book.workKey, controller.signal).then((text) => {
      if (active && text) setSynopsis(text);
    }).finally(() => { if (active) setLoadingSynopsis(false); });
    return () => { active = false; controller.abort(); };
  }, [book?.id, book?.workKey, book?.description, locale]);

  const handleTranslateSynopsis = async () => {
    if (!synopsis || translating) return;
    if (translatedSynopsis) { setShowingTranslated((value) => !value); return; }
    const current = generation.current;
    setTranslateError(null);
    setTranslating(true);
    try {
      const { Translation } = await import('@hzblj/expo-translation');
      const result = await Translation.translateAsync(synopsis, { to: locale });
      if (current === generation.current && result?.text) {
        setTranslatedSynopsis(result.text);
        setShowingTranslated(true);
      }
    } catch {
      if (current === generation.current) setTranslateError(t('explore.rec.translateError'));
    } finally {
      if (current === generation.current) setTranslating(false);
    }
  };

  return { synopsis, loadingSynopsis, showingTranslated, translating, translateError,
    displayedSynopsis: showingTranslated && translatedSynopsis ? translatedSynopsis : synopsis, handleTranslateSynopsis };
}
