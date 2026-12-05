import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useOpdsCatalogs } from '@/data/opds/client';
import { IconButton } from '@/ui/Button';

export function OpenOpdsButton() {
  const t = useT();
  const nav = useNav();
  const catalogs = useOpdsCatalogs((s) => s.catalogs);
  if (!catalogs.length) return null;
  return <IconButton icon="globe" label={t('opds.open')} tone="ghost" onPress={() => nav.navigate('OpdsCatalog', {})} />;
}
