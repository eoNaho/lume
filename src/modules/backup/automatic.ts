import { AppState, Platform } from 'react-native';
import { Directory, type File } from 'expo-file-system';
import { create } from 'zustand';
import { buildBackup, type BackupData } from '@/data/backup';
import { docStore, type Doc } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import { THEMES_COLLECTION } from '@/theme/custom';

const KEY = 'backup:auto';
const DAY = 24 * 60 * 60 * 1000;
export const AUTOMATIC_BACKUP_AVAILABLE = Platform.OS === 'android';
export const BACKUP_COLLECTIONS = [
  COLL.books, COLL.notes, COLL.sessions, COLL.collections, COLL.bookmarks,
  COLL.readingReminders, COLL.vocabulary, COLL.shelves, THEMES_COLLECTION,
] as const;

interface Configuration {
  uri?: string;
  folder?: string;
  days: number;
  lastBackup?: number;
}

interface State extends Configuration {
  running: boolean;
  error?: string;
}

export const useAutomaticBackup = create<State>(() => ({ days: 7, running: false }));

export function backupJson() {
  const data: BackupData = {};
  for (const name of BACKUP_COLLECTIONS) data[name] = [...docStore.snapshot<Doc>(name)];
  return buildBackup(data);
}

export async function configureAutomaticBackup(patch: Partial<Configuration>) {
  const current = useAutomaticBackup.getState();
  if (current.running) return;
  const next = {
    uri: current.uri, folder: current.folder, days: current.days, lastBackup: current.lastBackup, ...patch,
  };
  useAutomaticBackup.setState({ ...next, error: undefined });
  await docStore.setMeta(KEY, JSON.stringify(next));
}

export async function runAutomaticBackup(force = false) {
  const { uri, days, lastBackup, running } = useAutomaticBackup.getState();
  if (!AUTOMATIC_BACKUP_AVAILABLE || !uri || running) return;
  if (!force && lastBackup && Date.now() - lastBackup < days * DAY) return;

  useAutomaticBackup.setState({ running: true, error: undefined });
  let file: File | undefined;
  try {
    const directory = new Directory(uri);
    if (!directory.exists) throw new Error('Pasta indisponível');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    file = directory.createFile(`lume-backup-${stamp}.json`, 'application/json');
    await file.write(backupJson());
    const savedAt = Date.now();
    const { folder } = useAutomaticBackup.getState();
    await docStore.setMeta(KEY, JSON.stringify({ uri, folder, days, lastBackup: savedAt }));
    useAutomaticBackup.setState({ lastBackup: savedAt });
  } catch {
    try { if (file?.exists) file.delete(); } catch { /* o armazenamento pode ter sido desconectado */ }
    useAutomaticBackup.setState({ error: 'Não consegui salvar o backup. Verifique o espaço e o acesso à pasta escolhida.' });
  } finally {
    useAutomaticBackup.setState({ running: false });
  }
}

export function startAutomaticBackup() {
  if (!AUTOMATIC_BACKUP_AVAILABLE) return;
  let active = true;
  const check = () => {
    if (active && AppState.currentState === 'active') void runAutomaticBackup();
  };
  void docStore.getMeta(KEY).then((raw) => {
    if (!raw || !active || useAutomaticBackup.getState().uri) return;
    const saved = JSON.parse(raw) as Partial<Configuration>;
    if (typeof saved.uri === 'string' && [1, 7, 30].includes(saved.days ?? 0)) {
      useAutomaticBackup.setState({ ...saved, days: saved.days ?? 7 });
      check();
    }
  }).catch(() => {});
  const sub = AppState.addEventListener('change', check);
  const timer = setInterval(check, 60 * 60 * 1000);
  return () => { active = false; sub.remove(); clearInterval(timer); };
}
