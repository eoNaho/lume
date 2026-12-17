import type { Dict } from '../../types';

/** Audiobookshelf: conexão nos Ajustes e importação. */
export const absPt = {
  'abs.intro': 'Importe audiolivros do seu Audiobookshelf. No ABS, crie uma chave em Ajustes → Usuários → Chaves de API.',
  'abs.address': 'Endereço do Audiobookshelf',
  'abs.key': 'Chave de API',
  'abs.connect': 'Conectar',
  'abs.connecting': 'Conectando…',
  'abs.connected': ({ n }) => `Conectado. ${n} ${Number(n) === 1 ? 'biblioteca de livros' : 'bibliotecas de livros'}.`,
  'abs.connectedTo': 'Conectado a {url}',
  'abs.open': 'Abrir o Audiobookshelf',
  'abs.disconnect': 'Desconectar',
  'abs.notConnected': 'Conecte o seu Audiobookshelf em Ajustes.',
  'abs.searchPlaceholder': 'Buscar título, autor ou narrador',
  'abs.noLibraries': 'Nenhuma biblioteca de livros neste Audiobookshelf.',
  'abs.syncAhead': ({ minutes }) => `O Audiobookshelf está ${minutes} min à frente.`,
  'abs.syncGo': 'Ir para lá',
  'abs.empty': 'Esta biblioteca está vazia.',
  'abs.emptySearch': 'Nada encontrado.',
  'abs.more': 'Carregar mais',
  'abs.import': 'Importar',
  'abs.importA11y': 'Importar {title} para a estante',
  'abs.downloading': 'Baixando · {pct}%',
  'abs.arrived': '{title} está na sua estante',
  'abs.alreadyThere': '{title} já está na estante',
  'abs.failed': 'Não deu para importar',
} satisfies Dict;
