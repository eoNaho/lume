/**
 * Quais horários agendar. Notificação local não consegue "só avisar se a meta não foi batida" sozinha,
 * então agendamos os próximos dias de uma vez e REFAZEMOS o plano a cada abertura do app e a cada
 * sessão de leitura: bateu a meta hoje, o aviso de hoje sai da fila.
 */
export function planReminders(opts: { now: Date; hour: number; minute: number; days?: number; doneToday: boolean }): Date[] {
  const { now, hour, minute, days = 7, doneToday } = opts;
  const out: Date[] = [];
  for (let d = 0; d < days; d++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, hour, minute, 0, 0);
    if (at.getTime() <= now.getTime() + 30_000) continue; // já passou (ou passa em segundos)
    if (d === 0 && doneToday) continue;
    out.push(at);
  }
  return out;
}

export const pad2 = (n: number) => String(n).padStart(2, '0');
