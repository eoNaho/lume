import type { Dict } from '../../types';

/** Dados online (Open Library). */
export const metadataPt = {
  'metadata.search': 'Buscar dados online',
  'metadata.searching': 'Buscando…',
  'metadata.notFound': 'Não achei este livro na Open Library',
  'metadata.filled': ({ fields }) => `Preenchido: ${fields}`,
  'metadata.alreadyComplete': 'Este livro já tem tudo o que a Open Library trouxe',
  'metadata.searchFailed': 'Não deu para buscar',
  'metadata.checkConnection': 'Verifique a conexão e tente de novo.',
  'metadata.badStatus': ({ status }) => `A Open Library respondeu ${status}.`,

  'metadata.settingsTitle': 'Dados online',
  'metadata.settingsLabel': 'Buscar dados do livro na Open Library',
  'metadata.settingsHint': 'Mostra um botão na tela do livro. Ao tocar nele, o título e o autor são enviados à Open Library para trazer páginas, gênero e capa. Nada é enviado sem o toque.',
} satisfies Dict;
