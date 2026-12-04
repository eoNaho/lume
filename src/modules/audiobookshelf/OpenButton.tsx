import { useEffect } from 'react';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { loadAbs, useAbs } from '@/data/abs/client';
import { IconButton } from '@/ui/Button';

/** Botão da Estante (slot `library.actions`): só aparece com um Audiobookshelf conectado. */
export function OpenAudiobookshelfButton() {
  const nav = useNav();
  const t = useT();
  const { loaded, key } = useAbs();
  useEffect(() => {
    if (!loaded) void loadAbs();
  }, [loaded]);
  if (!key) return null;
  return <IconButton icon="headphones" label={t('abs.open')} onPress={() => nav.navigate('Audiobookshelf', {})} />;
}
