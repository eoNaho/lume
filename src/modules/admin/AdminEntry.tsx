import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useServer } from '@/data/server/session';
import { Button } from '@/ui/Button';

/** Atalho nos Ajustes (slot `settings.sections`), visível só para administradores do servidor. */
export function AdminEntry() {
  const nav = useNav();
  const t = useT();
  const isAdmin = useServer((s) => !!s.token && !!s.user?.isAdmin);
  if (!isAdmin) return null;
  return <Button label={t('admin.entry')} onPress={() => nav.navigate('Admin', {})} />;
}
