import { defineModule } from '@/core/module';
import { tNow } from '@/core/i18n';
import { syncEngine } from '@/data/sync/engine';
import { toast } from '@/ui/Toast';
import { ConflictsSection } from './ConflictsSection';
import { SyncPill } from './SyncPill';
import { SyncSection } from './SyncSection';

/**
 * Nuvem: estado da sincronização no Início, conta/login e conflitos nos Ajustes.
 * O motor em si mora em src/data/sync; este módulo é só a interface dele.
 */
export default defineModule({
  id: 'sync',
  dependsOn: ['settings'],
  slots: [
    { slot: 'home.header', component: SyncPill },
    { slot: 'settings.sections', group: 'account', order: 50, component: SyncSection },
    { slot: 'settings.sections', group: 'account', order: 51, component: ConflictsSection },
  ],
  setup() {
    // avisa uma vez por conflito novo; quem decide é a pessoa, em Ajustes
    const seen = new Set<string>();
    return syncEngine.subscribe(() => {
      const fresh = syncEngine.getSnapshot().conflicts.filter((c) => !seen.has(`${c.key}@${c.at}`));
      if (fresh.length === 0) return;
      fresh.forEach((c) => seen.add(`${c.key}@${c.at}`));
      toast.show(
        fresh.length === 1
          ? tNow('sync.conflicts.toastOne', { title: fresh[0].title })
          : tNow('sync.conflicts.toastMany', { n: fresh.length }),
      );
    });
  },
});
