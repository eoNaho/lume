import type { Dict } from '../../types';

/** Placar entre perfis. */
export const rankingEs = {
  'ranking.title': 'Clasificación',
  'ranking.period.week': '7 días',
  'ranking.period.month': 'Mes',
  'ranking.period.year': 'Año',
  'ranking.period.all': 'Todo',
  'ranking.ago.today': 'hoy',
  'ranking.ago.yesterday': 'ayer',
  'ranking.ago.days': ({ n }) => `hace ${n} días`,
  'ranking.loginHint': 'Inicia sesión en Ajustes para ver la clasificación con otros perfiles de tu servidor.',
  'ranking.youSuffix': ' (tú)',
  'ranking.you': 'Tú',
  'ranking.entryMeta': ({ days, streak }) => `${days} ${Number(days) === 1 ? 'día' : 'días'} leyendo · racha ${streak}`,
  'ranking.emptyBoard': 'Todavía no hay nadie en la clasificación.',
  'ranking.recent': 'Actividad reciente',
  'ranking.finished': 'terminó',
  'ranking.aBook': 'un libro',
  'ranking.emptyFeed': 'Cuando alguien termine un libro, aparecerá aquí.',
  'ranking.openA11y': 'Abrir clasificación',
  'ranking.weekTitle': 'Clasificación semanal',
  'ranking.youRank': ({ rank }) => `tú: puesto ${rank}`,
} satisfies Dict;
