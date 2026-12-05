import type { Dict } from '../../types';

export const opdsPt = {
  'opds.title': 'Catálogos OPDS',
  'opds.hint': 'Endereço de um catálogo OPDS na sua rede (Calibre-Web, Kavita, Standard Ebooks…). O app baixa direto, sem passar pelo servidor Lume.',
  'opds.url': 'https://servidor/opds',
  'opds.add': 'Adicionar catálogo',
  'opds.remove': 'Remover',
  'opds.open': 'Abrir catálogos OPDS',
  'opds.wait': 'Aguarde…',
  'opds.search': 'Buscar neste catálogo',
  'opds.openSection': 'Abrir pasta',
  'opds.download': 'Baixar para a estante',
  'opds.imported': ({ n }) => `${n} ${Number(n) === 1 ? 'livro na estante' : 'livros na estante'}`,
} satisfies Dict;
