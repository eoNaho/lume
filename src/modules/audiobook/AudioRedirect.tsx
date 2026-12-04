import { useEffect } from 'react';
import { View } from 'react-native';
import type { ReaderEngineProps } from '@/core/module';
import { useNav } from '@/core/routes';

/**
 * "Motor" do formato audio no leitor: o leitor de texto não serve para áudio, então quem abre um audiolivro
 * pelo caminho normal ("Começar a ler", continuar no Início) vai direto para o player.
 */
export function AudioRedirect({ book }: ReaderEngineProps) {
  const nav = useNav();
  useEffect(() => {
    nav.replace('AudioPlayer', { bookId: book.id });
  }, [nav, book.id]);
  return <View style={{ flex: 1 }} />;
}
