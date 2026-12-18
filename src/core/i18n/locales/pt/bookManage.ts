import type { Dict } from '../../types';

/** Opções do livro: nota, status, editar e apagar. */
export const bookManagePt = {
  'bookManage.backToShelf': 'Voltar à estante',
  'bookManage.gone': 'Este livro saiu da estante.',
  'bookManage.deleteTitle': ({ title }) => `Apagar "${title}"?`,
  'bookManage.deleteMessage': 'O livro sai da estante e das coleções. As notas, o lembrete e o arquivo deste aparelho também são removidos. Dá para desfazer logo depois. Isso também apaga o progresso e os marcadores.',
  'bookManage.deleteConfirm': 'Apagar',
  'bookManage.deleted': ({ title }) => `"${title}" apagado`,
  'bookManage.restoreFailed': 'Não foi possível restaurar o livro.',
  'bookManage.deleteFailed': 'Não foi possível apagar o livro.',
  'bookManage.yourRating': 'Sua nota',
  'bookManage.rateStars': ({ n }) => `Dar ${n} ${Number(n) === 1 ? 'estrela' : 'estrelas'}`,
  'bookManage.markUnread': 'Marcar como não lido',
  'bookManage.markRead': 'Marcar como lido',
  'bookManage.editData': 'Editar dados',
  'bookManage.deleteBook': 'Apagar livro',
  'bookManage.editTitle': 'Editar livro',
  'bookManage.field.genre': 'Gênero',
  'bookManage.field.pages': 'Páginas',
  'bookManage.field.series': 'Série (opcional)',
  'bookManage.field.seriesIndex': 'Número na série',
  'bookManage.field.tags': 'Tags separadas por vírgula',
  'bookManage.invalidVolume': 'Informe um número maior que zero ou deixe em branco.',
} satisfies Dict;
