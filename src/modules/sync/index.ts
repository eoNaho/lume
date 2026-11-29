import { defineModule } from '@/core/module';
import { SyncPill } from './SyncPill';
import { SyncSection } from './SyncSection';

/**
 * Nuvem: estado da sincronização no Início e conta/login nos Ajustes.
 * O motor em si mora em src/data/sync; este módulo é só a interface dele.
 */
export default defineModule({
  id: 'sync',
  dependsOn: ['settings'],
  slots: [
    { slot: 'home.header', component: SyncPill },
    { slot: 'settings.sections', order: 50, component: SyncSection },
  ],
});
