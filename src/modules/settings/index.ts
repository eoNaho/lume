import { defineModule } from '@/core/module';
import { SettingsScreen } from './SettingsScreen';
import { SettingsGroupScreen } from './SettingsGroups';

/** Ajustes: tema (inclui AMOLED), cor de destaque, idioma e metas. Seções de outros módulos entram por `settings.sections`, cada uma com um `group`: `appearance` aparece aqui, as demais em subtelas. */
export default defineModule({
  id: 'settings',
  screens: [
    { name: 'Settings', component: SettingsScreen },
    { name: 'SettingsGroup', component: SettingsGroupScreen },
  ],
});
