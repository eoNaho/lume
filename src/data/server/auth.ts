import { Platform } from 'react-native';
import { api, probe, type ServerInfo } from './api';
import { clearServerSession, normalizeUrl, setServerSession, type ServerUser } from './session';
import { syncEngine } from '../sync/engine';
import { serverAdapter } from '../sync/serverAdapter';

const deviceName = () => (Platform.OS === 'ios' ? 'iPhone/iPad' : Platform.OS === 'android' ? 'Android' : Platform.OS);

interface AuthResponse {
  token: string;
  user: ServerUser;
}

export async function connect(rawUrl: string): Promise<{ url: string; info: ServerInfo }> {
  const url = normalizeUrl(rawUrl);
  return { url, info: await probe(url) };
}

export class TotpRequiredError extends Error {
  constructor(readonly ticket: string) {
    super('totp');
  }
}

export async function login(rawUrl: string, username: string, password: string) {
  const url = normalizeUrl(rawUrl);
  const r = await api<AuthResponse & { totpRequired?: boolean; ticket?: string }>('/v1/auth/login', {
    baseUrl: url,
    auth: false,
    body: { username: username.trim(), password, deviceName: deviceName() },
  });
  if (r.totpRequired && r.ticket) throw new TotpRequiredError(r.ticket);
  await setServerSession(url, r.token, r.user);
  syncEngine.setAdapter(serverAdapter);
}

export async function loginTotp(rawUrl: string, ticket: string, code: string) {
  const url = normalizeUrl(rawUrl);
  const r = await api<AuthResponse>('/v1/auth/login/totp', {
    baseUrl: url,
    auth: false,
    body: { ticket, code: code.trim(), deviceName: deviceName() },
  });
  await setServerSession(url, r.token, r.user);
  syncEngine.setAdapter(serverAdapter);
}

export async function register(
  rawUrl: string,
  data: { username: string; password: string; displayName: string; invite?: string },
) {
  const url = normalizeUrl(rawUrl);
  const r = await api<AuthResponse>('/v1/auth/register', {
    baseUrl: url,
    auth: false,
    body: {
      username: data.username.trim(),
      password: data.password,
      displayName: data.displayName.trim() || undefined,
      invite: data.invite?.trim() || undefined,
      deviceName: deviceName(),
    },
  });
  await setServerSession(url, r.token, r.user);
  syncEngine.setAdapter(serverAdapter);
}

export async function logout() {
  try {
    await api('/v1/auth/logout', { method: 'POST', body: {}, timeoutMs: 5000 });
  } catch {
    /* sem rede: sai só localmente */
  }
  await clearServerSession();
  syncEngine.setAdapter(null);
}
