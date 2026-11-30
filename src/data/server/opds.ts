import { ApiError, api, buildUrl } from './api';

interface OpdsTokenInfo {
  createdAt: number;
  lastUsedAt: number | null;
}

const path = '/v1/opds/token';

export async function getOpdsToken(): Promise<OpdsTokenInfo | null> {
  try {
    const { token } = await api<{ token: OpdsTokenInfo | null }>(path);
    return token;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw new Error('Ative o catálogo OPDS no servidor Lume.');
    throw error;
  }
}

export async function createOpdsLink(baseUrl: string) {
  const { token, createdAt } = await api<{ token: string; createdAt: number }>(path, { method: 'PUT' });
  return { url: buildUrl('/v1/opds', { token }, baseUrl), createdAt, lastUsedAt: null };
}

export async function revokeOpdsToken() {
  await api(path, { method: 'DELETE' });
}
