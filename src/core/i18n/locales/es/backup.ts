import type { LocaleDict } from '../../core';

/** Backup, restauração e importação de CSV. */
export const backupEs: LocaleDict = {
  'backup.title': 'COPIA DE SEGURIDAD',
  'backup.hint': 'Guarda libros, notas, tiempo de lectura, colecciones y temas en un archivo. Los archivos de libros no se incluyen; guárdalos en el servidor o en el dispositivo.',
  'backup.wait': 'Espera…', 'backup.export': 'Exportar copia', 'backup.restore': 'Restaurar desde archivo',
  'backup.exportError': 'No se pudo exportar', 'backup.restoreError': 'No se pudo restaurar', 'backup.empty': 'La copia está vacía.',
  'backup.shareUnavailable': 'No se puede compartir en este dispositivo.', 'backup.shareTitle': 'Copia de Lume',
  'backup.restore.title': '¿Restaurar copia?',
  'backup.restore.body': ({ n }) => `${n} ${Number(n) === 1 ? 'elemento se combinará' : 'elementos se combinarán'} con tus datos. Los elementos con el mismo código serán sustituidos por los de la copia; no se borrará nada más.`,
  'backup.restore.confirm': 'Restaurar', 'backup.restore.done': ({ n }) => `${n} ${Number(n) === 1 ? 'elemento restaurado' : 'elementos restaurados'}`,
  'backup.folderError': 'No se pudo elegir la carpeta', 'backup.frequencyError': 'No se pudo guardar la frecuencia', 'backup.disableError': 'No se pudo desactivar la copia',
  'backup.csv.hint': 'Importa libros desde un CSV. Puedes adjuntar los archivos en los detalles de cada libro.',
  'backup.csv.import': ({ source }) => `Importar CSV de ${source}`, 'backup.csv.none': 'No hay libros nuevos en la hoja',
  'backup.csv.done': ({ n, skipped }) => `${n} ${Number(n) === 1 ? 'libro importado' : 'libros importados'}${Number(skipped) > 0 ? ` · ${skipped} omitidos` : ''}`,
  'backup.csvError': 'No se pudo importar la hoja', 'backup.auto.title': 'Copia automática',
  'backup.auto.hint': 'Android programa la copia tras el intervalo. Lume también la comprueba al abrirse. Quien tenga acceso a la carpeta puede leer los archivos JSON.',
  'backup.auto.last': ({ date }) => `Última copia el ${date}`, 'backup.auto.daily': 'Diaria', 'backup.auto.everyDays': ({ n }) => `Cada ${n} días`,
  'backup.auto.changeFolder': 'Cambiar carpeta', 'backup.auto.chooseFolder': 'Elegir carpeta', 'backup.auto.saving': 'Guardando…',
  'backup.auto.saveNow': 'Guardar ahora', 'backup.auto.disable': 'Desactivar', 'backup.auto.folderMissing': 'Carpeta no disponible',
  'backup.auto.saveError': 'No se pudo guardar la copia. Comprueba el espacio y el acceso a la carpeta elegida.',
  'backup.auto.scheduleError': 'Android no pudo programar la copia. Lume comprueba la carpeta al abrirse.',
};
