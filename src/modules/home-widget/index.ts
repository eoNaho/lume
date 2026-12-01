import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { THEMES_COLLECTION } from '@/theme/custom';
import { startReadingWidget } from './task';

/**
 * Mantém o widget do Android atualizado com a leitura e a meta diária.
 */
export default defineModule({
  id: 'homeWidget',
  collections: [COLL.books, COLL.sessions, THEMES_COLLECTION],
  setup: startReadingWidget,
});
