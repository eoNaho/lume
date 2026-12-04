import { AppState, Platform } from 'react-native';
import { Directory } from 'expo-file-system';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { create } from 'zustand';
import { tNow } from '@/core/i18n';
import { buildBackup, type BackupData } from '@/data/backup';
import { docStore, withLocalDocuments, type Doc } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import { THEMES_COLLECTION } from '@/theme/custom';
import { logFailure } from '@/core/diagnostics';

const KEY = 'backup:auto';
const TASK = 'lume:auto-backup';
const DAY = 24 * 60 * 60 * 1000;
export const AUTOMATIC_BACKUP_AVAILABLE = Platform.OS === 'android';
export const BACKUP_COLLECTIONS = [
  COLL.books, COLL.progress, COLL.readerSettings, COLL.listening, COLL.notes, COLL.sessions, COLL.collections, COLL.bookmarks,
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

const DEFAULT: Configuration = { uri: undefined, folder: undefined, days: 7, lastBackup: undefined };
export const useAutomaticBackup = create<State>(() => ({ ...DEFAULT, running: false }));

function parseConfig(raw: string | null): Configuration {
  if (!raw) return DEFAULT;
  try {
    const value = JSON.parse(raw) as Partial<Configuration>;
    return {
      uri: typeof value?.uri === 'string' ? value.uri : undefined,
      folder: typeof value?.folder === 'string' ? value.folder : undefined,
      days: [1, 7, 30].includes(value?.days ?? 0) ? value.days! : 7,
      lastBackup: Number.isFinite(value?.lastBackup) ? value.lastBackup : undefined,
    };
  } catch {
    return DEFAULT;
  }
}

export function backupJson(store = docStore) {
  const data: BackupData = {};
  for (const name of BACKUP_COLLECTIONS) data[name] = [...store.snapshot<Doc>(name)];
  return buildBackup(data);
}

async function syncSchedule(enabled: boolean) {
  if (!(await TaskManager.isAvailableAsync())) return;
  const registered = await TaskManager.isTaskRegisteredAsync(TASK);
  if (enabled && !registered) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 120 });
  else if (!enabled && registered) await BackgroundTask.unregisterTaskAsync(TASK);
}

let configuring = false;
export async function configureAutomaticBackup(patch: Partial<Configuration>) {
  const current = useAutomaticBackup.getState();
  if (current.running || configuring) return;
  configuring = true;
  try {
    const next = { ...parseConfig(await docStore.getMeta(KEY)), ...patch };
    await docStore.setMeta(KEY, JSON.stringify(next));
    useAutomaticBackup.setState({ ...next, error: undefined });
    await syncSchedule(!!next.uri);
  } finally {
    configuring = false;
  }
}

async function saveIfDue(store: typeof docStore, force: boolean) {
  const raw = await store.getMeta(KEY);
  const config = parseConfig(raw);
  if (!raw || !config.uri || (!force && config.lastBackup && Date.now() - config.lastBackup < config.days * DAY)) return config;

  const directory = new Directory(config.uri);
  if (!directory.exists) throw new Error(tNow('backup.auto.folderMissing'));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = directory.createFile(`lume-backup-${stamp}.json`, 'application/json');
  try {
    await file.write(backupJson(store));
  } catch (e) {
    try { if (file.exists) file.delete(); } catch { /* o armazenamento pode ter sido desconectado */ }
    throw e;
  }
  const saved = { ...config, lastBackup: Date.now() };
  return await store.setMetaIfUnchanged(KEY, raw, JSON.stringify(saved)) ? saved : parseConfig(await store.getMeta(KEY));
}

async function runBackup(task: () => Promise<Configuration>) {
  if (useAutomaticBackup.getState().running || configuring) return true;
  useAutomaticBackup.setState({ running: true, error: undefined });
  try {
    useAutomaticBackup.setState(await task());
    return true;
  } catch {
    useAutomaticBackup.setState({ error: tNow('backup.auto.saveError') });
    return false;
  } finally {
    useAutomaticBackup.setState({ running: false });
  }
}

export async function runAutomaticBackup(force = false) {
  if (!AUTOMATIC_BACKUP_AVAILABLE) return;
  await runBackup(() => saveIfDue(docStore, force));
}

if (AUTOMATIC_BACKUP_AVAILABLE) {
  TaskManager.defineTask(TASK, async () => {
    const ok = await runBackup(() => withLocalDocuments([...BACKUP_COLLECTIONS], (store) => saveIfDue(store, false)));
    return ok ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
  });
}

export function startAutomaticBackup() {
  if (!AUTOMATIC_BACKUP_AVAILABLE) return;
  let active = true;
  const check = () => {
    if (active && AppState.currentState === 'active') void runAutomaticBackup();
  };
  void docStore.getMeta(KEY).then((raw) => {
    if (!active || configuring || useAutomaticBackup.getState().uri) return;
    const saved = parseConfig(raw);
    useAutomaticBackup.setState(saved);
    if (saved.uri) void syncSchedule(true).catch(() => useAutomaticBackup.setState({ error: tNow('backup.auto.scheduleError') }));
    check();
  }).catch(logFailure('backup automático'));
  const sub = AppState.addEventListener('change', check);
  const timer = setInterval(check, 60 * 60 * 1000);
  return () => { active = false; sub.remove(); clearInterval(timer); };
}
