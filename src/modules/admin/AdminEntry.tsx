import { useNav } from '@/core/routes';
import { useServer } from '@/data/server/session';
import { Button } from '@/ui/Button';

/** Atalho nos Ajustes (slot `settings.sections`), visível só para administradores do servidor. */
export function AdminEntry() {
  const nav = useNav();
  const isAdmin = useServer((s) => !!s.token && !!s.user?.isAdmin);
  if (!isAdmin) return null;
  return <Button label="Administrar servidor" onPress={() => nav.navigate('Admin', {})} />;
}
