import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

/**
 * Conexão com o servidor próprio: endereço, token e perfil. Fica no armazenamento seguro
 * do aparelho (Keychain no iOS, Keystore no Android). O token vale só neste aparelho.
 */

const KEY = 'lume.server';

export interface ServerUser {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  share: boolean;
  isAdmin: boolean;
  totpEnabled?: boolean;
}

interface Saved {
  url: string;
  token: string;
  user: ServerUser;
  deviceId: string;
}

interface ServerState {
  loaded: boolean;
  url: string;
  token: string | null;
  user: ServerUser | null;
  /** Identifica este aparelho nas sessões de leitura, para vários aparelhos somarem em vez de se sobrescreverem. */
  deviceId: string;
}

const newDeviceId = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

export const useServer = create<ServerState>(() => ({ loaded: false, url: '', token: null, user: null, deviceId: '' }));

export const normalizeUrl = (raw: string) => {
  let u = raw.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u;
};

export async function loadServerSession() {
  const raw = await SecureStore.getItemAsync(KEY);
  const saved = raw ? (JSON.parse(raw) as Saved) : null;
  useServer.setState({
    loaded: true,
    url: saved?.url ?? '',
    token: saved?.token ?? null,
    user: saved?.user ?? null,
    deviceId: saved?.deviceId ?? newDeviceId(),
  });
  if (!saved) await persist();
}

async function persist() {
  const s = useServer.getState();
  await SecureStore.setItemAsync(KEY, JSON.stringify({ url: s.url, token: s.token ?? '', user: s.user, deviceId: s.deviceId }));
}

export async function setServerSession(url: string, token: string, user: ServerUser) {
  useServer.setState({ url, token, user });
  await persist();
}

export async function updateServerUser(user: ServerUser) {
  useServer.setState({ user });
  await persist();
}

/** Sai desta conta. O endereço do servidor fica salvo para facilitar entrar de novo. */
export async function clearServerSession() {
  useServer.setState({ token: null, user: null });
  await persist();
}

export const isLoggedIn = () => !!useServer.getState().token;
export const getDeviceId = () => useServer.getState().deviceId || 'default';
