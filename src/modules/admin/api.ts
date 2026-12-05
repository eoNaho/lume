import { api } from '@/data/server/api';

export interface AdminUser {
  id: string;
  username: string;
  displayName: string;
  isAdmin: boolean;
  disabled: boolean;
  totpEnabled?: boolean;
  createdAt: number;
  storageBytes: number;
  totalMinutes: number;
}
export interface Invite {
  code: string;
  createdAt: number;
  expiresAt: number;
  usedBy: string | null;
  usedAt: number | null;
}
export interface Backup {
  name: string;
  createdAt: number;
  dbBytes: number;
}

export const listUsers = () => api<{ users: AdminUser[] }>('/v1/admin/users');
export const patchUser = (id: string, body: { disabled?: boolean; isAdmin?: boolean }) =>
  api(`/v1/admin/users/${id}`, { method: 'PATCH', body });
export const resetUserPassword = (id: string, password: string) =>
  api(`/v1/admin/users/${id}/password`, { method: 'POST', body: { password, clearTotp: true } });
export const listInvites = () => api<{ invites: Invite[] }>('/v1/admin/invites');
export const createInvite = (days = 7) => api<{ code: string; expiresAt: number }>('/v1/admin/invites', { method: 'POST', body: { days } });
export const deleteInvite = (code: string) => api(`/v1/admin/invites/${code}`, { method: 'DELETE' });
export const listBackups = () => api<{ backups: Backup[] }>('/v1/admin/backups');
export const runBackup = () => api<Backup & { files: number }>('/v1/admin/backups', { method: 'POST', body: {} });
export interface DiagnosticReport {
  id: string;
  username: string;
  version: string;
  platform: string;
  createdAt: number;
  logs: { at: string; area: string; message: string; stack?: string }[];
}
export const listDiagnostics = () => api<{ reports: DiagnosticReport[] }>('/v1/admin/diagnostics');
export const deleteDiagnostic = (id: string) => api(`/v1/admin/diagnostics/${encodeURIComponent(id)}`, { method: 'DELETE' });
export type StorageKind = 'books' | 'audiobooks' | 'comics' | 'other';
/** `library` e `byType` só vêm de servidores novos. */
export const storage = () =>
  api<{ files: number; backups: number; library?: number; byType?: Record<StorageKind, { bytes: number; count: number }> }>('/v1/admin/storage');

export const fmtBytes = (n: number) =>
  n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
