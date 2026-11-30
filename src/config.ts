/**
 * Configuração central do app. Tudo que muda entre desenvolvimento e produção fica aqui.
 *
 * As variáveis EXPO_PUBLIC_* são lidas do arquivo .env (veja .env.example).
 */
export const config = {
  /**
   * Endereço sugerido do seu servidor (opcional). Sem ele, a pessoa digita em Ajustes > Conta e servidor.
   * Exemplo: https://lume.seu-tailnet.ts.net
   */
  defaultServerUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? '',

  /** Intervalo entre sincronizações automáticas, em ms. */
  syncIntervalMs: 60_000,
};
