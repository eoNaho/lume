import { defineModule } from '@/core/module';
import { startCustomThemes, THEMES_COLLECTION } from '@/theme/custom';
import { ThemesSection } from './ThemesSection';

/**
 * Temas: embutidos + criados pela pessoa (coleção `themes`, sincroniza entre aparelhos),
 * com editor, aviso de contraste e importar/exportar `.lumetheme.json`.
 */
export default defineModule({
  id: 'themes',
  dependsOn: ['settings'],
  collections: [THEMES_COLLECTION],
  slots: [{ slot: 'settings.sections', group: 'appearance', order: 5, component: ThemesSection }],
  setup() {
    return startCustomThemes();
  },
});
