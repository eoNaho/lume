/**
 * Relógio da sessão de leitura. Só conta o tempo em que a pessoa está de fato lendo:
 * pausa sozinho depois de `IDLE_MS` sem virar página/rolar e enquanto o app está em segundo plano.
 */

export const IDLE_MS = 90_000;

export interface Clock {
  /** Tempo ativo acumulado. */
  activeMs: number;
  /** Última vez que o relógio andou. */
  last: number;
  /** Última atividade (virar página, rolar, tocar). */
  lastActivity: number;
}

export const newClock = (now: number): Clock => ({ activeMs: 0, last: now, lastActivity: now });

/** Registra atividade: o relógio volta a contar a partir de agora. */
export const ping = (c: Clock, now: number): Clock => ({ ...c, lastActivity: now });

/** Avança até `now`. Em segundo plano ou depois do limite sem atividade, o tempo não conta. */
export function tick(c: Clock, now: number, foreground = true): Clock {
  const dt = Math.max(0, now - c.last);
  const activeUntil = c.lastActivity + IDLE_MS;
  const counted = foreground ? Math.max(0, Math.min(dt, activeUntil - c.last)) : 0;
  return { ...c, activeMs: c.activeMs + counted, last: now };
}

export const isPaused = (c: Clock, now: number) => now - c.lastActivity >= IDLE_MS;

export const formatClock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Recomeça a contar de `now` sem somar o intervalo anterior (voltar do segundo plano). */
export const rebase = (c: Clock, now: number): Clock => ({ ...c, last: now });
