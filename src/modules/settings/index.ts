import { defineModule } from '@/core/module';
import { SettingsScreen } from './SettingsScreen';

/** Ajustes: tema (inclui AMOLED), cor de destaque, idioma e metas. Aceita seções de outros módulos. */
export default defineModule({
  id: 'settings',
  screens: [{ name: 'Settings', component: SettingsScreen }],
});
