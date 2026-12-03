import * as Application from 'expo-application';
import { Platform } from 'react-native';
import { docStore } from '@/data/docStore';

const KEY = 'diagnostics.logs.v1';
const LIMIT = 80;
const MAX_TEXT = 1200;

export interface DiagnosticLog {
  id: string;
  at: number;
  area: string;
  message: string;
  stack?: string;
}

let logs: DiagnosticLog[] = [];
let ready = false;

function clean(value: string) {
  return value
    .replace(/(authorization\s*[:=]\s*bearer\s+)\S+/gi, '$1[removido]')
    .replace(/((?:token|password|passwd|secret|api[_-]?key|access[_-]?key)\s*[=:]\s*)[^\s&,;]+/gi, '$1[removido]')
    .replace(/https?:\/\/[^\s/@]+:[^\s/@]+@/gi, 'https://[removido]@')
    .slice(0, MAX_TEXT);
}

async function persist() {
  try {
    await docStore.setMeta(KEY, JSON.stringify(logs));
  } catch {
    // A falha do armazenamento de diagnóstico não pode interromper o app.
  }
}

export async function recordDiagnostic(area: string, error: unknown) {
  const value = error instanceof Error ? error : new Error(String(error));
  logs = [{
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(), area: clean(area), message: clean(value.message || value.name),
    ...(value.stack ? { stack: clean(value.stack) } : {}),
  }, ...logs].slice(0, LIMIT);
  await persist();
}

export async function readDiagnosticLogs() {
  if (!ready) {
    try {
      const saved = JSON.parse((await docStore.getMeta(KEY)) ?? '[]') as unknown;
      if (Array.isArray(saved)) logs = saved.filter((item): item is DiagnosticLog =>
        !!item && typeof item === 'object' && typeof item.id === 'string'
        && typeof item.at === 'number' && typeof item.area === 'string' && typeof item.message === 'string',
      ).slice(0, LIMIT);
    } catch {
      logs = [];
    }
    ready = true;
  }
  return [...logs];
}

export async function clearDiagnosticLogs() {
  logs = [];
  await persist();
}

/** Relatório no formato que o servidor aceita em `POST /v1/diagnostics` (o texto já vem limpo de tokens e senhas). */
export function diagnosticPayload(entries: readonly DiagnosticLog[]) {
  return {
    version: Application.nativeApplicationVersion ?? 'desconhecida',
    platform: `${Platform.OS} · ${Application.applicationId ?? 'app'} · ${Application.nativeBuildVersion ?? 'build desconhecida'}`,
    logs: entries.map(({ at, area, message, stack }) => ({
      at: new Date(at).toISOString(), area, message, ...(stack ? { stack } : {}),
    })),
  };
}

export function diagnosticReport(entries: readonly DiagnosticLog[]) {
  return JSON.stringify({ app: 'Lume', ...diagnosticPayload(entries) }, null, 2);
}

export function startDiagnosticCapture() {
  void readDiagnosticLogs();
  const runtime = globalThis as typeof globalThis & {
    ErrorUtils?: {
      getGlobalHandler?: () => (error: Error, isFatal?: boolean) => void;
      setGlobalHandler?: (handler: (error: Error, isFatal?: boolean) => void) => void;
    };
  };
  const errorUtils = runtime.ErrorUtils;
  const previous = errorUtils?.getGlobalHandler?.();
  if (errorUtils?.setGlobalHandler) {
    errorUtils.setGlobalHandler((error, fatal) => {
      void recordDiagnostic(fatal ? 'erro fatal' : 'erro não tratado', error);
      previous?.(error, fatal);
    });
  }
}

/**
 * Para o `.catch` de tarefas em segundo plano (agendar lembrete, backup automático, widget...):
 * a falha não interrompe nada nem incomoda a pessoa, mas fica registrada no diagnóstico em vez de sumir.
 *
 *   void replan().catch(logFailure('lembrete diário'));
 */
export const logFailure = (area: string) => (error: unknown) => {
  void recordDiagnostic(area, error);
};
