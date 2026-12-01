import type { LocaleDict } from '../../core';

/** Placar entre perfis. */
export const rankingEn: LocaleDict = {
  'ranking.title': 'Leaderboard',
  'ranking.period.week': '7 days',
  'ranking.period.month': 'Month',
  'ranking.period.year': 'Year',
  'ranking.period.all': 'All time',
  'ranking.ago.today': 'today',
  'ranking.ago.yesterday': 'yesterday',
  'ranking.ago.days': ({ n }) => `${n} days ago`,
  'ranking.loginHint': 'Sign in under Settings to see the leaderboard with the other profiles on your server.',
  'ranking.youSuffix': ' (you)',
  'ranking.you': 'You',
  'ranking.entryMeta': ({ days, streak }) => `${days} ${Number(days) === 1 ? 'day' : 'days'} reading · streak ${streak}`,
  'ranking.emptyBoard': 'No one on the leaderboard yet.',
  'ranking.recent': 'Recent activity',
  'ranking.finished': 'finished',
  'ranking.aBook': 'a book',
  'ranking.emptyFeed': 'When someone finishes a book, it shows up here.',
  'ranking.openA11y': 'Open leaderboard',
  'ranking.weekTitle': 'Weekly leaderboard',
  'ranking.youRank': ({ rank }) => `you at #${rank}`,
};
