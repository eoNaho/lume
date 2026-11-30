import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { THEMES_COLLECTION } from '@/theme/custom';
import { BackupSection } from './BackupSection';

/**
 * Backup local: exporta e restaura livros, notas, sessões, coleções e temas num arquivo JSON,
 * sem precisar de servidor. Aparece nos Ajustes.
 */
export default defineModule({
  id: 'backup',
  dependsOn: ['settings'],
  collections: [COLL.books, COLL.notes, COLL.sessions, COLL.collections, COLL.bookmarks, COLL.readingReminders, COLL.vocabulary, COLL.shelves, THEMES_COLLECTION],
  slots: [{ slot: 'settings.sections', order: 90, component: BackupSection }],
});
