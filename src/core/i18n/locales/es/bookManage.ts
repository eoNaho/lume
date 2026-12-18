import type { LocaleDict } from '../../core';

/** Opções do livro: nota, status, editar e apagar. */
export const bookManageEs: LocaleDict = {
  'bookManage.backToShelf': 'Volver a la estantería',
  'bookManage.gone': 'Este libro ya no está en la estantería.',
  'bookManage.deleteTitle': ({ title }) => `¿Eliminar "${title}"?`,
  'bookManage.deleteMessage': 'El libro sale de la estantería y de las colecciones. Sus notas, el recordatorio y el archivo de este dispositivo también se eliminan. Puedes deshacer justo después. También se eliminan el progreso y los marcadores.',
  'bookManage.deleteConfirm': 'Eliminar',
  'bookManage.deleted': ({ title }) => `"${title}" eliminado`,
  'bookManage.restoreFailed': 'No se pudo restaurar el libro.',
  'bookManage.deleteFailed': 'No se pudo eliminar el libro.',
  'bookManage.yourRating': 'Tu nota',
  'bookManage.rateStars': ({ n }) => `Dar ${n} ${Number(n) === 1 ? 'estrella' : 'estrellas'}`,
  'bookManage.markUnread': 'Marcar como no leído',
  'bookManage.markRead': 'Marcar como leído',
  'bookManage.editData': 'Editar datos',
  'bookManage.deleteBook': 'Eliminar libro',
  'bookManage.editTitle': 'Editar libro',
  'bookManage.field.genre': 'Género',
  'bookManage.field.pages': 'Páginas',
  'bookManage.field.series': 'Serie (opcional)',
  'bookManage.field.seriesIndex': 'Número en la serie',
  'bookManage.field.tags': 'Etiquetas separadas por comas',
  'bookManage.invalidVolume': 'Indica un número mayor que cero o déjalo en blanco.',
};
