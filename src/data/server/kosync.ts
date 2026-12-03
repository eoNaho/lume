import { api, buildUrl } from './api';

/** Senha do KOReader (protocolo kosync). Separada da do Lume: o KOReader só sabe mandar o MD5 dela. */
export interface KosyncStatus {
  enabled: boolean;
  createdAt: number | null;
  username: string;
}

export const getKosync = () => api<KosyncStatus>('/v1/kosync/key');
export const setKosyncPassword = (password: string) => api<{ enabled: boolean }>('/v1/kosync/key', { method: 'PUT', body: { password } });
export const disableKosync = () => api<{ enabled: boolean }>('/v1/kosync/key', { method: 'DELETE' });

/** Endereço que se coloca no KOReader (Servidor personalizado). */
export const kosyncServerUrl = (baseUrl: string) => buildUrl('/kosync', undefined, baseUrl).replace(/\/$/, '');
