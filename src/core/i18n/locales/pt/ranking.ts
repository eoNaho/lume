import type { Dict } from '../../types';

/** Placar entre perfis. */
export const rankingPt = {
  'ranking.title': 'Placar',
  'ranking.feedTitle': 'Sua atividade',
  'ranking.feedHint': 'Leituras, recomendações e atividade do servidor',
  'ranking.personal': 'Suas leituras recentes',
  'ranking.personalEmpty': 'Suas leituras recentes aparecem aqui.',
  'ranking.recommendations': 'Sugestões para você',
  'ranking.recommendationsEmpty': 'Visite Explorar para encontrar recomendações.',
  'ranking.period.week': '7 dias',
  'ranking.period.month': 'Mês',
  'ranking.period.year': 'Ano',
  'ranking.period.all': 'Tudo',
  'ranking.ago.today': 'hoje',
  'ranking.ago.yesterday': 'ontem',
  'ranking.ago.days': ({ n }) => `há ${n} dias`,
  'ranking.loginHint': 'Entre em Ajustes para ver o placar com os outros perfis do seu servidor.',
  'ranking.youSuffix': ' (você)',
  'ranking.you': 'Você',
  'ranking.entryMeta': ({ days, streak }) => `${days} ${Number(days) === 1 ? 'dia' : 'dias'} lendo · sequência ${streak}`,
  'ranking.emptyBoard': 'Ninguém no placar ainda.',
  'ranking.recent': 'Atividade recente',
  'ranking.finished': 'terminou',
  'ranking.aBook': 'um livro',
  'ranking.emptyFeed': 'Quando alguém terminar um livro, aparece aqui.',
  'ranking.openA11y': 'Abrir placar',
  'ranking.weekTitle': 'Placar da semana',
  'ranking.youRank': ({ rank }) => `você em ${rank}º`,
} satisfies Dict;

export type RankingKey = keyof typeof rankingPt;
