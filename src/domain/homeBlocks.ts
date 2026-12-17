/**
 * Ordem dos blocos do Início. `saved` é o que a pessoa arrumou; ids novos (de um módulo recém-ligado)
 * entram no fim, na ordem padrão, e ids que não existem mais somem.
 */
export function orderBlocks(defaults: readonly string[], saved: readonly string[]): string[] {
  const known = new Set(defaults);
  const kept = saved.filter((id, i) => known.has(id) && saved.indexOf(id) === i);
  return [...kept, ...defaults.filter((id) => !kept.includes(id))];
}

/** Troca o bloco de lugar com o vizinho (-1 sobe, 1 desce). Nos limites não muda nada. */
export function moveBlock(order: readonly string[], id: string, dir: -1 | 1): string[] {
  const from = order.indexOf(id);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= order.length) return [...order];
  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
