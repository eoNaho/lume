import { defineModule } from '@/core/module';
import { BackupSection } from './BackupSection';
import { BACKUP_COLLECTIONS, startAutomaticBackup } from './automatic';

/**
 * Backup local: exporta e restaura livros, notas, sessões, coleções e temas num arquivo JSON,
 * sem precisar de servidor. Aparece nos Ajustes.
 */
export default defineModule({
  id: 'backup',
  dependsOn: ['settings'],
  collections: [...BACKUP_COLLECTIONS],
  slots: [{ slot: 'settings.sections', group: 'data', order: 90, component: BackupSection }],
  setup: startAutomaticBackup,
});
