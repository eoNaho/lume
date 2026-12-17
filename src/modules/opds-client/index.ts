import { defineModule } from '@/core/module';
import { OpdsScreen } from './OpdsScreen';
import { OpdsSection } from './OpdsSection';
import { OpenOpdsButton } from './OpenButton';

/**
 * Catálogos OPDS externos (Calibre-Web, Kavita, Standard Ebooks…). O app fala direto com o endereço
 * que a pessoa cadastrou; o servidor Lume não entra. Ajustes para cadastrar; botão na Estante para abrir.
 */
export default defineModule({
  id: 'opds-client',
  dependsOn: ['settings', 'library'],
  screens: [{ name: 'OpdsCatalog', component: OpdsScreen }],
  slots: [
    { slot: 'settings.sections', group: 'data', order: 87, component: OpdsSection },
    { slot: 'library.actions', order: 7, component: OpenOpdsButton },
  ],
});
