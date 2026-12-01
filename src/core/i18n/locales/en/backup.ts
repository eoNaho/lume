import type { LocaleDict } from '../../core';

/** Backup, restauração e importação de CSV. */
export const backupEn: LocaleDict = {
  'backup.title': 'BACKUP',
  'backup.hint': 'Saves books, notes, reading time, collections and themes to a file. Book files are not included; keep them on the server or your device.',
  'backup.wait': 'Please wait…', 'backup.export': 'Export backup', 'backup.restore': 'Restore from file',
  'backup.exportError': 'Could not export', 'backup.restoreError': 'Could not restore', 'backup.empty': 'The backup is empty.',
  'backup.shareUnavailable': 'Sharing is not available on this device.', 'backup.shareTitle': 'Lume backup',
  'backup.restore.title': 'Restore backup?',
  'backup.restore.body': ({ n }) => `${n} ${Number(n) === 1 ? 'item will be merged' : 'items will be merged'} with your existing data. Items with the same ID will be replaced by the backup; nothing else will be deleted.`,
  'backup.restore.confirm': 'Restore', 'backup.restore.done': ({ n }) => `${n} ${Number(n) === 1 ? 'item restored' : 'items restored'}`,
  'backup.folderError': 'Could not choose the folder', 'backup.frequencyError': 'Could not save the frequency', 'backup.disableError': 'Could not disable backup',
  'backup.csv.hint': 'Import books from a CSV. You can attach files in each book’s details.',
  'backup.csv.import': ({ source }) => `Import CSV from ${source}`, 'backup.csv.none': 'No new books in the spreadsheet',
  'backup.csv.done': ({ n, skipped }) => `${n} ${Number(n) === 1 ? 'book imported' : 'books imported'}${Number(skipped) > 0 ? ` · ${skipped} skipped` : ''}`,
  'backup.csvError': 'Could not import the spreadsheet', 'backup.auto.title': 'Automatic backup',
  'backup.auto.hint': 'Android schedules a backup after the interval. Lume also checks when opened. Anyone with access to the folder can read the JSON files.',
  'backup.auto.last': ({ date }) => `Last backup on ${date}`, 'backup.auto.daily': 'Daily', 'backup.auto.everyDays': ({ n }) => `Every ${n} days`,
  'backup.auto.changeFolder': 'Change folder', 'backup.auto.chooseFolder': 'Choose folder', 'backup.auto.saving': 'Saving…',
  'backup.auto.saveNow': 'Save now', 'backup.auto.disable': 'Disable', 'backup.auto.folderMissing': 'Folder unavailable',
  'backup.auto.saveError': 'Could not save the backup. Check storage space and access to the selected folder.',
  'backup.auto.scheduleError': 'Android could not schedule the backup. Lume checks the folder when opened.',
};
