import { defineModule } from '@/core/module';
import { AdminEntry } from './AdminEntry';
import { AdminScreen } from './AdminScreen';

/** Administração do servidor (convites, pessoas, espaço, backups). Aparece nos Ajustes só para admins. */
export default defineModule({
  id: 'admin',
  dependsOn: ['settings', 'sync'],
  screens: [{ name: 'Admin', component: AdminScreen }],
  slots: [{ slot: 'settings.sections', group: 'account', order: 60, component: AdminEntry }],
});
