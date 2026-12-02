import type { Dict } from '../../types';

/** Notas, grifos, citações e exportação. */
export const notesPt = {
  'notes.title': 'Minhas notas',
  'notes.singleTitle': 'Anotação',
  'notes.itemCount': ({ n }) => `${n} ${Number(n) === 1 ? 'item' : 'itens'}`,
  'notes.filteringBy': ({ title }) => `Filtrando por: ${title}`,

  'notes.filter.all': 'Todas',
  'notes.filter.highlights': 'Grifos',
  'notes.filter.notes': 'Notas',
  'notes.color.yellow': 'Amarelo',
  'notes.color.green': 'Verde',
  'notes.color.blue': 'Azul',
  'notes.color.pink': 'Rosa',
  'notes.allColors': 'Todas as cores',

  'notes.kind.highlight': 'Grifo',
  'notes.kind.note': 'Nota',
  'notes.kind.highlightColor': ({ color }) => `Grifo · ${color}`,
  'notes.page': ({ n }) => `Pág. ${n}`,
  'notes.removedBook': 'Livro removido',
  'notes.deleteTitle': 'Apagar anotação?',
  'notes.delete': 'Apagar',
  'notes.deleteHint': 'Segure para apagar',
  'notes.emptyColor': 'Nenhum grifo com essa cor.',
  'notes.empty': 'Nada por aqui ainda. Durante a leitura, segure um trecho para grifar.',

  'notes.image': 'Imagem',
  'notes.text': 'Texto',
  'notes.shareImageA11y': ({ title }) => `Compartilhar citação de ${title} como imagem`,
  'notes.shareTextA11y': ({ title }) => `Compartilhar citação de ${title} como texto`,
  'notes.bookFallback': 'Livro',
  'notes.shareUnavailable': 'Compartilhar não está disponível neste aparelho.',
  'notes.shareQuote': 'Compartilhar citação',
  'notes.imageErrorTitle': 'Não deu para gerar a imagem',
  'notes.sendAsText': 'Enviar como texto',

  'notes.preparing': 'Preparando…',
  'notes.export': ({ n }) => `Exportar notas · ${n}`,
  'notes.exportTitle': ({ title }) => `Notas de ${title}`,
  'notes.exportError': 'Não deu para exportar',

  'notes.markdown.note': 'nota',
  'notes.markdown.notes': 'notas',
  'notes.markdown.highlight': 'grifo',
  'notes.markdown.highlightWith': ({ marker }) => `grifo ${marker}`,
  'notes.markdown.page': ({ n }) => `pág. ${n}`,

  'notes.card.sheetTitle': 'Cartão de citação',
  'notes.card.quoteLabel': 'CITAÇÃO',
  'notes.card.styleLabel': 'Estilo',
  'notes.card.stylePaper': 'Papel',
  'notes.card.styleDark': 'Editorial',
  'notes.card.styleCover': 'Capa',
  'notes.card.styleMinimal': 'Minimal',
  'notes.card.formatLabel': 'Formato',
  'notes.card.formatPortrait': 'Retrato 4:5',
  'notes.card.formatStory': 'Stories 9:16',
  'notes.card.shareButton': 'Compartilhar imagem',
  'notes.card.exporting': 'Gerando imagem…',
  'notes.card.shareDialog': 'Compartilhar citação',
  'notes.card.sharingUnavailable': 'Compartilhar não está disponível neste aparelho.',
  'notes.card.exportErrorTitle': 'Não deu para gerar a imagem',
  'notes.card.sendAsText': 'Enviar como texto',
} satisfies Dict;

export type NotesKey = keyof typeof notesPt;
