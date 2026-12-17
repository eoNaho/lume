import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { THEMES_COLLECTION } from '@/theme/custom';
import { WidgetsEntry } from './WidgetsEntry';
import { WidgetsScreen } from './WidgetsScreen';
import { startReadingWidget } from './task';

/**
 * 7 widgets Android da tela inicial (leitura atual, meta diária, atalho, fila,
 * recomendações, sequência e leituras do mês) + galeria de prévia em Ajustes.
 */
export default defineModule({
  id: 'homeWidget',
  dependsOn: ['settings'],
  collections: [COLL.books, COLL.progress, COLL.sessions, THEMES_COLLECTION],
  screens: [{ name: 'Widgets', component: WidgetsScreen }],
  slots: [{ slot: 'settings.sections', group: 'appearance', order: 18, component: WidgetsEntry }],
  setup: startReadingWidget,
});
