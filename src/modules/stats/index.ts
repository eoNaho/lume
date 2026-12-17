import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { HomeProgress } from './HomeProgress';
import { StatsScreen } from './StatsScreen';

/**
 * Estatísticas: meta anual, minutos da semana, sequência e gêneros.
 * Também encaixa a meta do dia e a sequência na tela Início, pelo slot `home.body`.
 */
export default defineModule({
  id: 'stats',
  collections: [COLL.books, COLL.sessions],
  tabs: [{ name: 'Stats', title: 'Estatísticas', titleKey: 'shell.tab.stats', icon: 'chart', order: 3, component: StatsScreen }],
  slots: [{ slot: 'home.body', id: 'progress', titleKey: 'home.block.progress', order: 10, component: HomeProgress }],
});
