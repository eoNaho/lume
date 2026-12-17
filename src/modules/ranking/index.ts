import { defineModule } from '@/core/module';
import { HomeRanking } from './HomeRanking';
import { LeaderboardScreen } from './LeaderboardScreen';

/**
 * Placar: ranking de horas entre os perfis do servidor e atividade recente.
 * Mostra o top da semana no Início (`home.body`); a tela completa abre ao tocar.
 */
export default defineModule({
  id: 'ranking',
  dependsOn: ['home'],
  screens: [{ name: 'Leaderboard', component: LeaderboardScreen }],
  slots: [{ slot: 'home.body', id: 'ranking', titleKey: 'home.block.ranking', order: 20, component: HomeRanking }],
});
