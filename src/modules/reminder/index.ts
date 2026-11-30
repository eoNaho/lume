import { AppState } from 'react-native';
import { defineModule } from '@/core/module';
import { events } from '@/core/events';
import { COLL } from '@/domain/actions';
import { replan } from './notify';
import { ReminderSection } from './ReminderSection';
import { loadReminder } from './store';

/**
 * Lembrete diário de leitura. Agenda os próximos 7 dias e refaz o plano ao abrir o app e a cada sessão,
 * assim o aviso de hoje some quando a meta já foi batida. Configuração local, por aparelho.
 */
export default defineModule({
  id: 'reminder',
  dependsOn: ['settings'],
  collections: [COLL.sessions, COLL.books],
  slots: [{ slot: 'settings.sections', order: 30, component: ReminderSection }],
  setup() {
    void loadReminder().then(() => replan().catch(() => {}));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void replan().catch(() => {}));
    const off = events.on('session:logged', () => void replan().catch(() => {}));
    return () => {
      sub.remove();
      off();
    };
  },
});
