import type { MessageKey } from '@/core/i18n/core';

/** Converte falhas conhecidas do atualizador em chaves para a interface. */
export function updateErrorKey(message: string): MessageKey | null {
  if (/conexão com a internet/i.test(message)) return 'updates.error.network';
  if (/Nenhuma versão estável/i.test(message)) return 'updates.error.noRelease';
  if (/GitHub não respondeu/i.test(message)) return 'updates.error.github';
  if (/versão publicada está incompleta/i.test(message)) return 'updates.error.incomplete';
  if (/manifesto/i.test(message)) return 'updates.error.manifest';
  if (/assinatura/i.test(message)) return 'updates.error.signature';
  if (/APK.*(verificação|manifesto|incompleto)/i.test(message)) return 'updates.error.apk';
  if (/carregar as preferências/i.test(message)) return 'updates.error.loadPrefs';
  return null;
}
