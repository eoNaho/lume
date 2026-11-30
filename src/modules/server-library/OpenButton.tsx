import { useNav } from '@/core/routes';
import { IconButton } from '@/ui/Button';

/** Botão da Estante (slot `library.actions`): abre a tela de baixar livros do servidor. */
export function OpenServerLibraryButton() {
  const nav = useNav();
  return <IconButton icon="cloud" label="Baixar livros do servidor" onPress={() => nav.navigate('ServerLibrary', {})} />;
}
