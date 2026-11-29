import type { Doc } from './docStore';

/**
 * Backup local: um JSON com todas as coleções que a pessoa criou (livros, notas, sessões, coleções, temas).
 * Não leva os arquivos dos livros (são grandes e já têm cópia no servidor, se a pessoa quiser) nem as preferências.
 * Restaurar MESCLA: documentos com o mesmo id são sobrescritos pelo do backup; nada que já existe é apagado.
 */

export const BACKUP_APP = 'lume';
export const BACKUP_VERSION = 1;

export type BackupData = Record<string, Doc[]>;

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  createdAt: number;
  collections: BackupData;
}

export function buildBackup(collections: BackupData, now = Date.now()): string {
  const file: BackupFile = { app: BACKUP_APP, version: BACKUP_VERSION, createdAt: now, collections };
  return JSON.stringify(file);
}

const isDoc = (d: unknown): d is Doc => typeof d === 'object' && d !== null && typeof (d as Doc).id === 'string' && (d as Doc).id !== '';

/** Lê e valida um backup. Lança um erro em português, pronto para mostrar à pessoa. */
export function parseBackup(text: string, allowed: readonly string[]): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Este arquivo não é um backup do Lume (não é um JSON válido).');
  }
  const f = raw as Partial<BackupFile> | null;
  if (!f || f.app !== BACKUP_APP || typeof f.collections !== 'object' || f.collections === null) {
    throw new Error('Este arquivo não é um backup do Lume.');
  }
  if (typeof f.version !== 'number' || f.version > BACKUP_VERSION) {
    throw new Error('Este backup é de uma versão mais nova do Lume. Atualize o app para restaurar.');
  }
  const collections: BackupData = {};
  for (const [name, docs] of Object.entries(f.collections)) {
    if (!allowed.includes(name) || !Array.isArray(docs)) continue; // coleção desconhecida é ignorada, não é erro
    collections[name] = docs.filter(isDoc);
  }
  return { app: BACKUP_APP, version: f.version, createdAt: typeof f.createdAt === 'number' ? f.createdAt : 0, collections };
}

export const countDocs = (data: BackupData) => Object.values(data).reduce((n, docs) => n + docs.length, 0);
