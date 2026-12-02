import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { IconButton } from '@/ui/Button';

/** Botão da Estante (slot `library.actions`): abre a tela de baixar livros do servidor. */
export function OpenServerLibraryButton() {
  const nav = useNav();
  const t = useT();
  return <IconButton icon="cloud" label={t('serverLibrary.open')} onPress={() => nav.navigate('ServerLibrary', {})} />;
}
