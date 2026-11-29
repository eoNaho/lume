import { create } from 'zustand';
import { docStore } from '@/data/docStore';

const KEY = 'reminder.cfg';

interface Cfg {
  enabled: boolean;
  hour: number;
  minute: number;
}

interface State extends Cfg {
  loaded: boolean;
  set: (patch: Partial<Cfg>) => void;
}

/** Lembrete é POR APARELHO (permissão e horário variam), então fica em meta local, fora da sincronização. */
export const useReminder = create<State>((set, get) => ({
  enabled: false,
  hour: 20,
  minute: 0,
  loaded: false,
  set: (patch) => {
    set(patch);
    const { enabled, hour, minute } = get();
    void docStore.setMeta(KEY, JSON.stringify({ enabled, hour, minute }));
  },
}));

export async function loadReminder() {
  const raw = await docStore.getMeta(KEY);
  try {
    const cfg = raw ? (JSON.parse(raw) as Partial<Cfg>) : {};
    useReminder.setState({
      enabled: !!cfg.enabled,
      hour: Number.isInteger(cfg.hour) ? cfg.hour! : 20,
      minute: Number.isInteger(cfg.minute) ? cfg.minute! : 0,
      loaded: true,
    });
  } catch {
    useReminder.setState({ loaded: true });
  }
}
