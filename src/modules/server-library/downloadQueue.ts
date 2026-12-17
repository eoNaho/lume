import { create } from 'zustand';
import { WorkQueue } from './queue';

export const EMPTY_STEPS: Record<string, string> = {};
export const useDownloadSteps = create<{ bySession: Record<string, Record<string, string>> }>(() => ({ bySession: {} }));
const queues = new Map<string, WorkQueue>();

export function queueOf(session: string) {
  const existing = queues.get(session);
  if (existing) return existing;
  const created = new WorkQueue(2);
  queues.set(session, created);
  return created;
}

/** Título de cada trabalho (por chave), para a lista de downloads mostrar o nome e não só o passo. */
const titles = new Map<string, string>();
export const downloadTitle = (key: string) => titles.get(key);
export function setDownloadTitle(key: string, title: string) {
  titles.set(key, title);
}

export function setDownloadStep(session: string, key: string, label: string | null) {
  useDownloadSteps.setState(({ bySession }) => {
    const steps = { ...bySession[session] };
    if (label === null) {
      delete steps[key];
      titles.delete(key);
    } else steps[key] = label;
    const next = { ...bySession };
    if (Object.keys(steps).length) next[session] = steps;
    else delete next[session];
    return { bySession: next };
  });
}
