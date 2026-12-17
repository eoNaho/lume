/** Últimas buscas, da mais nova para a mais antiga, sem repetir (ignora maiúscula) e com no máximo `max`. */
export function pushHistory(list: readonly string[], term: string, max = 8): string[] {
  const clean = term.trim().replace(/\s+/g, ' ');
  if (clean.length < 2) return [...list];
  const key = clean.toLowerCase();
  return [clean, ...list.filter((item) => item.toLowerCase() !== key)].slice(0, max);
}

/** Lê o que foi guardado, descartando lixo (o valor vem de um texto no disco). */
export function parseHistory(raw: string | null | undefined, max = 8): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim().length >= 2).slice(0, max) : [];
  } catch {
    return [];
  }
}
