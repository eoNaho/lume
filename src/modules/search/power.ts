/** Abaixo disto, sem carregar, a indexação espera. */
export const LOW_BATTERY = 0.2;

/** Regra pura: indexar só com bateria razoável, carregando ou sem economia de energia. */
export function mayIndex(level: number, charging: boolean, lowPower: boolean): boolean {
  if (charging) return true;
  if (lowPower) return false;
  // nível desconhecido (-1, emulador) não deve travar a indexação
  return level < 0 || level >= LOW_BATTERY;
}
