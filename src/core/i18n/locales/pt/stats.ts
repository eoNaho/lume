import type { Dict } from '../../types';

/** Estatísticas e metas. */
export const statsPt = {
  'stats.title': 'Seu ano',
  'stats.goalOf': ({ n }) => `de ${n} ${Number(n) === 1 ? 'livro' : 'livros'}`,
  'stats.annualGoal': 'Meta anual',
  'stats.goalReached': 'Meta batida!',
  'stats.goalRemaining': ({ n }) => `Faltam ${n} ${Number(n) === 1 ? 'livro' : 'livros'} para chegar lá.`,
  'stats.weekMinutes': 'Minutos nesta semana',
  'stats.weekProgress': ({ done, goal }) => `${done} de ${goal} min`,
  'stats.tile.pages': 'páginas',
  'stats.tile.reading': 'lendo',
  'stats.tile.record': 'dias recorde',

  'stats.genres': 'Gêneros',
  'stats.summaryTitle': ({ year }) => `Resumo de ${year}`,
  'stats.summaryEmpty': 'Assim que você ler, o resumo do ano aparece aqui.',
  'stats.summary.books': 'livros lidos',
  'stats.summary.minutes': 'de leitura',
  'stats.summary.days': 'dias lendo',
  'stats.summary.bestMonth': ({ month }) => `Seu melhor mês foi ${month}.`,
  'stats.summary.topGenre': ({ genre }) => `Gênero favorito: ${genre}.`,
  'stats.summary.bestDay': ({ n }) => `Seu dia mais longo teve ${n} min.`,

  'stats.achievements': 'Conquistas',
  'stats.achievementsCount': ({ done, total }) => `${done} de ${total}`,
  'stats.achievementA11y': ({ title, desc, done, percent }) => `${title}. ${desc}. ${Number(done) ? 'Conquistada' : `${percent} por cento`}`,
  'stats.seeFinished': 'Ver coleção de lidos →',

  'stats.achievement.first.title': 'Primeira página virada',
  'stats.achievement.first.desc': 'Termine 1 livro',
  'stats.achievement.five.title': 'Leitor frequente',
  'stats.achievement.five.desc': 'Termine 5 livros',
  'stats.achievement.ten.title': 'Estante em dia',
  'stats.achievement.ten.desc': 'Termine 10 livros',
  'stats.achievement.streak7.title': 'Semana inteira',
  'stats.achievement.streak7.desc': 'Leia 7 dias seguidos',
  'stats.achievement.streak30.title': 'Hábito de ferro',
  'stats.achievement.streak30.desc': 'Leia 30 dias seguidos',
  'stats.achievement.hours10.title': 'Dez horas',
  'stats.achievement.hours10.desc': 'Some 10 horas de leitura',
  'stats.achievement.hours100.title': 'Cem horas',
  'stats.achievement.hours100.desc': 'Some 100 horas de leitura',
  'stats.achievement.pages1000.title': 'Mil páginas',
  'stats.achievement.pages1000.desc': 'Leia 1.000 páginas',

  'stats.dailyGoal': 'Meta de hoje',
  'stats.dailyProgress': ({ done, goal }) => `${done}/${goal} min`,
  'stats.streak': 'Sequência',
  'stats.keepGoing': 'Não pare agora!',
  'stats.startStreak': 'Leia hoje para começar',
  'stats.dayRead': ({ day, n }) => `${day}: ${n} ${Number(n) === 1 ? 'minuto' : 'minutos'}`,
  'stats.dayEmpty': ({ day }) => `${day}: sem leitura`,
} satisfies Dict;

export type StatsKey = keyof typeof statsPt;
